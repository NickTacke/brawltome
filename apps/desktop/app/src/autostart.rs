//! Start with Windows: what to do with the registration at start, and the setting's command.

use tauri::plugin::TauriPlugin;
use tauri::State;
use tauri::{AppHandle, Wry};
use tauri_plugin_autostart::ManagerExt;

use crate::settings::{Settings, SettingsStore};

/// the launch argument the registration carries, so a start at login can be told from a click
pub const AUTOSTART_ARGUMENT: &str = "--autostarted";

/// what windows has for the app
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Registration {
    On,
    /// the player turned it off in task manager or in the startup apps
    TurnedOff,
    /// never registered, turned off in the app, or removed by the uninstaller, which keeps the settings
    Missing,
}

#[derive(Debug, PartialEq, Eq)]
pub enum StartupAction {
    Register,
    Unregister,
    /// the player changed it in windows (task manager, startup apps); the setting follows
    AdoptSystemState,
    Keep,
}

/// what to do at start: the first start registers the default, later starts follow what the player did in windows
pub fn startup_action(
    is_first_start: bool,
    wants_autostart: bool,
    registration: Registration,
) -> StartupAction {
    let is_on = registration == Registration::On;

    if wants_autostart == is_on {
        return StartupAction::Keep;
    }

    // an uninstall took the entry but not the setting, so installing again brings it back
    let is_lost = registration == Registration::Missing;

    if !is_first_start && !is_lost {
        return StartupAction::AdoptSystemState;
    }

    if wants_autostart {
        return StartupAction::Register;
    }

    StartupAction::Unregister
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WindowAtStart {
    Open,
    /// nobody asked for it, so it must not come up over the game
    OpenUnlessGameRuns,
    StayInTray,
}

/// a click opens the main window, a login doesn't. nor does the installer's restart after an update, whose arguments
/// are the ones from before it, unless the player has yet to sign in
pub fn window_at_start(
    is_autostart: bool,
    is_restart_after_update: bool,
    is_signed_out: bool,
) -> WindowAtStart {
    if is_restart_after_update && is_signed_out {
        return WindowAtStart::OpenUnlessGameRuns;
    }

    if is_restart_after_update || is_autostart {
        return WindowAtStart::StayInTray;
    }

    WindowAtStart::Open
}

pub fn was_autostarted(arguments: &[String]) -> bool {
    arguments
        .iter()
        .any(|argument| argument == AUTOSTART_ARGUMENT)
}

/// registers the app to start at login, with the argument that marks such a start
pub fn plugin() -> TauriPlugin<Wry> {
    tauri_plugin_autostart::Builder::new()
        .arg(AUTOSTART_ARGUMENT)
        .build()
}

/// brings the registration and the setting together at start; debug builds leave it alone, so a dev binary is
/// never registered
pub fn sync_at_start(app: &AppHandle, store: &SettingsStore) -> Result<(), String> {
    if cfg!(debug_assertions) {
        return Ok(());
    }

    // what the player set isn't known yet, and the next start can still sync it
    let settings = store.get();
    if settings.is_unread {
        return Ok(());
    }

    let registration = read_registration(app)?;

    match startup_action(
        store.was_created_now(),
        settings.starts_with_windows,
        registration,
    ) {
        StartupAction::Register => set_registration(app, true),
        StartupAction::Unregister => set_registration(app, false),
        StartupAction::AdoptSystemState => {
            adopt_system_state(store, registration == Registration::On)
        }
        StartupAction::Keep => Ok(()),
    }
}

fn read_registration(app: &AppHandle) -> Result<Registration, String> {
    let is_enabled = app
        .autolaunch()
        .is_enabled()
        .map_err(|error| format!("read autostart: {error}"))?;

    if is_enabled {
        return Ok(Registration::On);
    }

    if is_turned_off_in_windows(&app.package_info().name) {
        return Ok(Registration::TurnedOff);
    }

    Ok(Registration::Missing)
}

/// task manager keeps its own value per startup app, also after the app's registration is gone
#[cfg(windows)]
fn is_turned_off_in_windows(app_name: &str) -> bool {
    use windows_registry::{CURRENT_USER, LOCAL_MACHINE};

    const STARTUP_APPROVED_KEY: &str =
        r"Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run";

    // an app that runs as administrator is registered for the whole machine
    [CURRENT_USER, LOCAL_MACHINE].into_iter().any(|hive| {
        hive.open(STARTUP_APPROVED_KEY)
            .and_then(|key| key.get_value(app_name))
            .is_ok_and(|value| has_turned_off_time(&value))
    })
}

#[cfg(not(windows))]
fn is_turned_off_in_windows(_app_name: &str) -> bool {
    false
}

/// the last eight of its twelve bytes are the time the player turned it off, zero while it is on
#[cfg(any(windows, test))]
fn has_turned_off_time(startup_approved: &[u8]) -> bool {
    startup_approved.len() == 12 && startup_approved[4..].iter().any(|byte| *byte != 0)
}

/// registers or unregisters, whatever the system has now; debug builds leave it alone
fn set_registration(app: &AppHandle, is_enabled: bool) -> Result<(), String> {
    if cfg!(debug_assertions) {
        return Ok(());
    }

    let launcher = app.autolaunch();

    if is_enabled {
        return launcher
            .enable()
            .map_err(|error| format!("register autostart: {error}"));
    }

    launcher
        .disable()
        .map_err(|error| format!("unregister autostart: {error}"))
}

fn adopt_system_state(store: &SettingsStore, is_registered: bool) -> Result<(), String> {
    log::info!(
        "start with Windows was changed outside the app, the setting is now {is_registered}"
    );

    store.update(|settings| settings.starts_with_windows = is_registered)?;

    Ok(())
}

/// saves the setting, then applies it; a refusal puts the setting back
fn change_setting(
    store: &SettingsStore,
    is_enabled: bool,
    apply: impl FnOnce(bool) -> Result<(), String>,
) -> Result<Settings, String> {
    let previous = store.get().starts_with_windows;
    let settings = store.update(|settings| settings.starts_with_windows = is_enabled)?;

    let Err(error) = apply(is_enabled) else {
        return Ok(settings);
    };

    if let Err(restore_error) = store.update(|settings| settings.starts_with_windows = previous) {
        log::warn!("put the start with Windows setting back: {restore_error}");
    }

    Err(error)
}

#[tauri::command]
pub fn set_starts_with_windows(
    is_enabled: bool,
    app: AppHandle,
    store: State<'_, SettingsStore>,
) -> Result<Settings, String> {
    let changed = change_setting(&store, is_enabled, |wants_autostart| {
        set_registration(&app, wants_autostart)
    });

    // the page's console reaches no log in release builds, so a refusal is logged here
    changed.inspect_err(|error| log::warn!("set start with Windows to {is_enabled}: {error}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn arguments(values: &[&str]) -> Vec<String> {
        values.iter().map(|value| value.to_string()).collect()
    }

    #[test]
    fn the_window_opens_for_a_click_and_after_an_update_only_to_sign_in() {
        use WindowAtStart::{Open, OpenUnlessGameRuns, StayInTray};

        assert_eq!(window_at_start(false, false, false), Open);
        assert_eq!(window_at_start(false, false, true), Open);
        assert_eq!(window_at_start(true, false, false), StayInTray);
        assert_eq!(window_at_start(true, false, true), StayInTray);

        assert_eq!(window_at_start(false, true, false), StayInTray);
        assert_eq!(window_at_start(false, true, true), OpenUnlessGameRuns);
        assert_eq!(window_at_start(true, true, true), OpenUnlessGameRuns);
    }

    #[test]
    fn the_first_start_makes_the_system_match_the_setting() {
        use Registration::{Missing, On};

        assert_eq!(startup_action(true, true, Missing), StartupAction::Register);
        assert_eq!(startup_action(true, false, On), StartupAction::Unregister);
        assert_eq!(startup_action(true, true, On), StartupAction::Keep);
        assert_eq!(startup_action(true, false, Missing), StartupAction::Keep);
    }

    #[test]
    fn a_later_start_takes_what_the_player_set_in_windows() {
        use Registration::{On, TurnedOff};

        assert_eq!(
            startup_action(false, true, TurnedOff),
            StartupAction::AdoptSystemState
        );
        assert_eq!(
            startup_action(false, false, On),
            StartupAction::AdoptSystemState
        );
        assert_eq!(startup_action(false, true, On), StartupAction::Keep);
        assert_eq!(startup_action(false, false, TurnedOff), StartupAction::Keep);
    }

    #[test]
    fn installing_again_brings_back_what_the_uninstaller_removed() {
        use Registration::Missing;

        assert_eq!(
            startup_action(false, true, Missing),
            StartupAction::Register
        );
        assert_eq!(startup_action(false, false, Missing), StartupAction::Keep);
    }

    #[test]
    fn task_manager_marks_a_turned_off_app_with_the_time() {
        let turned_on = [2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
        let turned_off = [3, 0, 0, 0, 0xc4, 0x11, 0x5e, 0x9b, 0x2f, 0x6d, 0xdc, 0x01];

        assert!(!has_turned_off_time(&turned_on));
        assert!(has_turned_off_time(&turned_off));
        assert!(!has_turned_off_time(&[]));
    }

    #[test]
    fn turning_it_off_in_windows_after_a_first_start_without_changes_is_adopted() {
        let directory = tempfile::tempdir().unwrap();
        let first = SettingsStore::open(directory.path());
        let first_action = startup_action(
            first.was_created_now(),
            first.get().starts_with_windows,
            Registration::Missing,
        );

        let second = SettingsStore::open(directory.path());
        let second_action = startup_action(
            second.was_created_now(),
            second.get().starts_with_windows,
            Registration::TurnedOff,
        );

        assert_eq!(first_action, StartupAction::Register);
        assert_eq!(second_action, StartupAction::AdoptSystemState);
    }

    #[test]
    fn adopting_the_system_state_saves_it() {
        let directory = tempfile::tempdir().unwrap();
        let store = SettingsStore::open(directory.path());

        adopt_system_state(&store, false).unwrap();

        assert!(!store.get().starts_with_windows);
        assert!(
            !SettingsStore::open(directory.path())
                .get()
                .starts_with_windows
        );
    }

    #[test]
    fn knows_an_autostart_from_a_click() {
        assert!(was_autostarted(&arguments(&[
            "app.exe",
            AUTOSTART_ARGUMENT
        ])));
        assert!(!was_autostarted(&arguments(&["app.exe"])));
    }

    #[test]
    fn a_change_that_applies_is_saved() {
        let directory = tempfile::tempdir().unwrap();
        let store = SettingsStore::open(directory.path());
        let mut applied = Vec::new();

        let settings = change_setting(&store, false, |is_enabled| {
            applied.push(is_enabled);
            Ok(())
        })
        .unwrap();

        assert!(!settings.starts_with_windows);
        assert_eq!(applied, vec![false]);
        assert!(
            !SettingsStore::open(directory.path())
                .get()
                .starts_with_windows
        );
    }

    #[test]
    fn a_refused_change_puts_the_setting_back_and_says_why() {
        let directory = tempfile::tempdir().unwrap();
        let store = SettingsStore::open(directory.path());
        store
            .update(|settings| settings.starts_with_windows = true)
            .unwrap();

        let result = change_setting(&store, false, |_| {
            Err("register autostart: access denied".to_string())
        });

        assert_eq!(result.unwrap_err(), "register autostart: access denied");
        assert!(store.get().starts_with_windows);
        assert!(
            SettingsStore::open(directory.path())
                .get()
                .starts_with_windows
        );
    }
}
