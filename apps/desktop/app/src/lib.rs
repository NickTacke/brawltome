//! BrawlTome desktop overlay library entrypoint.
//! Tauri builder + plugin wiring + setup callback that wires the focused modules.

pub mod account;
pub mod api_failure;
pub mod app_status;
pub mod autostart;
pub mod detection_source;
pub mod lobby_client;
mod log_prune;
pub mod main_window;
pub mod match_usage;
pub mod overlay_view;
pub mod overlay_window;
pub mod post_match;
pub mod quiet_relaunch;
pub mod session;
pub mod session_runner;
pub mod settings;
pub mod tray;
mod tray_icon;
pub mod updater;
pub mod updater_artifact;
pub mod uploads;
pub mod valhallans;

use std::sync::Arc;
use std::time::{Duration, SystemTime};

use brawltome_detection::Event;
use tauri::{AppHandle, Manager, RunEvent};
use tauri_plugin_opener::OpenerExt;
use tokio::sync::mpsc;

use account::{AccountClient, AccountHandle, AccountPorts};
use app_status::GameStatus;
use autostart::{was_autostarted, window_at_start, WindowAtStart};
use lobby_client::LobbyClient;
use overlay_window::{OverlayPosition, OverlayWindow};
use session::Input;
use session_runner::{LinkOpener, OverlaySurface, SessionHandle};
use settings::SettingsStore;
use uploads::{UploadClient, UploadPorts};

const DEFAULT_API_URL: &str = "https://api.brawltome.app";

/// in the user folder, where the game writes a replay of every online match
const REPLAYS_FOLDER: &str = "BrawlhallaReplays";

/// detection needs a moment after the start to find a game that runs already
const FIND_GAME_TIME: Duration = Duration::from_secs(5);

const SETTINGS_RETRY_INTERVAL: Duration = Duration::from_secs(5);

/// a development build uploads to another server, so it keeps off the installed app's list
const UPLOADS_LIST: &str = if cfg!(debug_assertions) {
    "uploads-development.json"
} else {
    "uploads.json"
};

/// Build the log plugin with our standard config: rotating per-launch files
/// in the platform log dir, plus stdout + webview targets in dev only.
fn build_log_plugin() -> tauri::plugin::TauriPlugin<tauri::Wry> {
    use tauri_plugin_log::{Target, TargetKind};

    // One log file per launch. Timestamp keeps filenames sortable and unique;
    // colons are not legal on Windows so the format uses dashes.
    let stamp = chrono::Utc::now().format("%Y-%m-%dT%H-%M-%SZ").to_string();
    let file_name = format!("BrawlTome_{stamp}");

    let mut builder = tauri_plugin_log::Builder::default()
        .clear_targets()
        .target(Target::new(TargetKind::LogDir {
            file_name: Some(file_name),
        }))
        .level(if cfg!(debug_assertions) {
            log::LevelFilter::Debug
        } else {
            log::LevelFilter::Info
        });

    // Stdout + webview console only in dev. Stdout is redundant on installed
    // Windows builds (no console attached), and the webview console isn't
    // useful when devtools is gated to debug builds.
    if cfg!(debug_assertions) {
        builder = builder
            .target(Target::new(TargetKind::Stdout))
            .target(Target::new(TargetKind::Webview));
    }

    builder.build()
}

pub fn run() {
    tauri::Builder::default()
        // first, so a second start hands over and exits before any other plugin starts
        .plugin(tauri_plugin_single_instance::init(
            |app, arguments, _directory| {
                // a login start while the app already runs is not a request to see it
                if !was_autostarted(&arguments) {
                    main_window::open(app);
                }
            },
        ))
        .plugin(autostart::plugin())
        .plugin(build_log_plugin())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            overlay_window::overlay_content_resized,
            overlay_window::get_overlay_view,
            overlay_window::open_player_profile,
            overlay_window::retry_lookup,
            settings::get_settings,
            settings::set_overlay_position,
            settings::set_uploads_matches,
            settings::set_uploads_custom_rooms,
            autostart::set_starts_with_windows,
            main_window::get_app_status,
            main_window::close_main_window,
            main_window::set_overlay_paused,
            account::get_account,
            account::sign_in,
            account::cancel_sign_in,
            account::sign_out,
        ])
        .setup(|app| {
            // Best-effort: keep the log dir bounded. Runs synchronously on
            // startup; ~tens of ms even with 10+ files, so it's fine before
            // the window is shown.
            if let Ok(log_dir) = app.path().app_log_dir() {
                log_prune::prune_log_dir(&log_dir, 10);
            }

            let settings = open_settings(app.handle());
            start_overlay(app.handle(), settings.get().overlay_position)?;

            start_account(app.handle())?;

            // before the window reads the setting; a failure is not worth stopping the app
            if let Err(error) = autostart::sync_at_start(app.handle(), &settings) {
                log::warn!("{error}");
            }

            settings::forward_changes(app.handle(), settings.subscribe());
            app.manage(settings);
            read_settings_again(app.handle());
            start_uploads(app.handle())?;
            let session = app.state::<SessionHandle>().inner().clone();
            updater::spawn(app.handle(), session.clone());
            tray::install(app.handle(), session)?;

            let launch_arguments: Vec<String> = std::env::args().collect();
            // the marker is taken at every start, so a stale one can't close the window of a later start
            let is_restart_after_update = is_restart_after_update(app.handle());
            let is_signed_out = app
                .state::<AccountHandle>()
                .state()
                .borrow()
                .is_signed_out();
            let window = window_at_start(
                was_autostarted(&launch_arguments),
                is_restart_after_update,
                is_signed_out,
            );
            start_main_window(app.handle(), window);

            // Open devtools automatically in dev builds. Tauri compiles devtools
            // into debug builds only; this just auto-launches the panel so we
            // don't have to find the small, mostly hidden overlay to open it.
            #[cfg(debug_assertions)]
            {
                if let Some(window) = app.get_webview_window("overlay") {
                    window.open_devtools();
                }
            }

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(keep_running_without_windows);
}

/// the app lives in the tray, so closing its last window is no reason to quit. only that asks to exit without a
/// code: tray quit passes one, and the updater and a windows logoff end the process directly
fn keep_running_without_windows(_app: &AppHandle, event: RunEvent) {
    if let RunEvent::ExitRequested {
        code: None, api, ..
    } = event
    {
        api.prevent_exit();
    }
}

fn open_settings(app: &AppHandle) -> SettingsStore {
    let directory = app.path().app_config_dir().unwrap_or_else(|error| {
        // the app config folder can't be named without a home folder; the temp folder always can, so the app
        // still starts, with settings that may not outlive the session
        let fallback = std::env::temp_dir().join(&app.config().identifier);
        log::warn!(
            "find the config folder for settings: {error}; using {}",
            fallback.display()
        );
        fallback
    });

    SettingsStore::open(&directory)
}

/// detection feeds the session, and the session drives the overlay window
fn start_overlay(app: &AppHandle, position: OverlayPosition) -> Result<(), String> {
    let overlay = OverlayWindow::new(app);
    overlay.set_position(position);
    let app_version = app.package_info().version.to_string();
    let lookup = LobbyClient::new(&api_url(), &app_version)
        .map_err(|error| format!("start the lobby client: {error}"))?;
    let cache_directory = app
        .path()
        .app_cache_dir()
        .map_err(|error| format!("find the cache folder for detection: {error}"))?;

    // the detection source and the runner spawn tokio tasks, so they start inside tauri's runtime
    let runtime = tauri::async_runtime::handle();
    let _runtime_context = runtime.inner().enter();
    let detection_events = detection_source::start(cache_directory);
    let session_events = tap_game_process(detection_events, Arc::clone(&overlay));
    let session = session_runner::spawn(
        session_events,
        Arc::new(lookup),
        Arc::clone(&overlay) as Arc<dyn OverlaySurface>,
        Arc::new(BrowserLinks(app.clone())),
    );

    app.manage(overlay);
    app.manage(session);

    Ok(())
}

/// signing in and out, on a task of its own: a lobby's end drops what the session runs
fn start_account(app: &AppHandle) -> Result<(), String> {
    let app_version = app.package_info().version.to_string();
    let api = Arc::new(AccountClient::new(&api_url(), &app_version)?);

    let runtime = tauri::async_runtime::handle();
    let _runtime_context = runtime.inner().enter();
    let account = account::spawn(AccountPorts {
        api,
        store: account::system_token_store(),
        links: Arc::new(BrowserLinks(app.clone())),
        app_status: app.state::<SessionHandle>().status(),
        // the name windows gives the pc; the site shows it to the player
        device_name: std::env::var("COMPUTERNAME").unwrap_or_default(),
    });

    account::forward_state(app, account.state());
    // the overlay needs an account
    let session = app.state::<SessionHandle>().inner().clone();
    tokio::spawn(account::follow_signed_out(
        account.state(),
        move |is_signed_out| session.send(Input::SignedOut(is_signed_out)),
    ));
    app.manage(account);

    Ok(())
}

/// at login, something else may still hold the file open
fn read_settings_again(app: &AppHandle) {
    if !app.state::<SettingsStore>().get().is_unread {
        return;
    }

    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        loop {
            tokio::time::sleep(SETTINGS_RETRY_INTERVAL).await;

            let settings = app.state::<SettingsStore>().read_again();
            if !settings.is_unread {
                app.state::<Arc<OverlayWindow>>()
                    .set_position(settings.overlay_position);
                return;
            }
        }
    });
}

/// between matches only, for a player who is signed in
fn start_uploads(app: &AppHandle) -> Result<(), String> {
    let app_version = app.package_info().version.to_string();
    let api = Arc::new(UploadClient::new(&api_url(), &app_version)?);
    let home = app
        .path()
        .home_dir()
        .map_err(|error| format!("find the replays folder: {error}"))?;
    let data_directory = app
        .path()
        .app_local_data_dir()
        .map_err(|error| format!("find the folder for the uploads list: {error}"))?;

    let runtime = tauri::async_runtime::handle();
    let _runtime_context = runtime.inner().enter();
    uploads::spawn(UploadPorts {
        api,
        account: app.state::<AccountHandle>().inner().clone(),
        app_status: app.state::<SessionHandle>().status(),
        folder: home.join(REPLAYS_FOLDER),
        queue_path: data_directory.join(UPLOADS_LIST),
        settings: app.state::<SettingsStore>().subscribe(),
    });

    Ok(())
}

/// the installer's restart after a background update
fn is_restart_after_update(app: &AppHandle) -> bool {
    let Some(directory) = quiet_relaunch::directory(app) else {
        return false;
    };

    quiet_relaunch::take(&directory, SystemTime::now())
}

/// the window follows the session's status; a start that doesn't show it doesn't build it at all
fn start_main_window(app: &AppHandle, window: WindowAtStart) {
    let status = app.state::<SessionHandle>().status();

    main_window::forward_status(app, status);

    match window {
        WindowAtStart::Open => main_window::open(app),
        WindowAtStart::OpenUnlessGameRuns => open_unless_game_runs(app),
        WindowAtStart::StayInTray => {}
    }
}

/// with the game open, its card asks to sign in instead
fn open_unless_game_runs(app: &AppHandle) {
    let app = app.clone();

    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(FIND_GAME_TIME).await;

        let status = app.state::<SessionHandle>().status();
        let is_game_closed = status.borrow().game == GameStatus::NotRunning;
        if is_game_closed {
            main_window::open(&app);
        }
    });
}

fn api_url() -> String {
    let configured = std::env::var("BRAWLTOME_API_URL").unwrap_or_default();
    let configured = configured.trim();

    if configured.is_empty() {
        return DEFAULT_API_URL.to_string();
    }

    configured.to_string()
}

/// the overlay finds the game's monitor through its process; the session gets every event unchanged
fn tap_game_process(
    mut detection_events: mpsc::Receiver<Event>,
    overlay: Arc<OverlayWindow>,
) -> mpsc::Receiver<Event> {
    let (sender, receiver) = mpsc::channel(32);

    tokio::spawn(async move {
        while let Some(event) = detection_events.recv().await {
            match &event {
                Event::GameFound { process_id } => overlay.set_game_process(Some(*process_id)),
                Event::GameClosed => overlay.set_game_process(None),
                _ => {}
            }

            if sender.send(event).await.is_err() {
                break;
            }
        }
    });

    receiver
}

/// opens profile links in the default browser
struct BrowserLinks(AppHandle);

impl LinkOpener for BrowserLinks {
    fn open(&self, url: &str) {
        if let Err(error) = self.0.opener().open_url(url, None::<&str>) {
            log::warn!("open {url} in the browser: {error}");
        }
    }
}
