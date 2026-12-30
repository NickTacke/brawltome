//! The settings file: `settings.json` inside the app's config folder.

use std::fs::File;
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, PoisonError};

use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{AppHandle, Emitter, State};
use tokio::sync::watch;

use crate::overlay_window::{OverlayPosition, OverlayWindow};

const FILE_NAME: &str = "settings.json";
const TEMP_FILE_NAME: &str = "settings.json.tmp";
const SETTINGS_EVENT: &str = "app://settings";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub overlay_position: OverlayPosition,
    pub starts_with_windows: bool,
    pub uploads_matches: bool,
    /// on their own, as a custom room is often a private one
    pub uploads_custom_rooms: bool,
    /// something held the file open, so these are stand-ins for what the player set
    #[serde(skip)]
    pub is_unread: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            overlay_position: OverlayPosition::default(),
            starts_with_windows: true,
            uploads_matches: true,
            uploads_custom_rooms: false,
            is_unread: false,
        }
    }
}

pub struct SettingsStore {
    path: PathBuf,
    settings: watch::Sender<Settings>,
    /// held through a write, so two updates can't write in the wrong order
    writing: Mutex<()>,
    was_created_now: bool,
}

impl SettingsStore {
    /// reads `<directory>/settings.json`, making the folder and the file if they are missing; whatever it can't read
    /// becomes the default. never fails: a folder it can't make only costs the saves, which then say why
    pub fn open(directory: &Path) -> Self {
        if let Err(error) = std::fs::create_dir_all(directory) {
            log::warn!(
                "create the settings folder {}: {error}; using the defaults",
                directory.display()
            );
        }

        let path = directory.join(FILE_NAME);
        let (mut settings, was_created_now) = read_settings(&path);

        // saved at once, so the next start knows it isn't the first, even if the player never changes a setting
        if was_created_now {
            if let Err(error) = write_settings(&path, &settings) {
                log::warn!("{error}");
                // turning uploading off couldn't be saved either
                settings.uploads_matches = false;
            }
        }

        Self {
            path,
            settings: watch::Sender::new(settings),
            writing: Mutex::new(()),
            was_created_now,
        }
    }

    /// reads a file that couldn't be opened at the start
    pub fn read_again(&self) -> Settings {
        let _writing = self.writing.lock().unwrap_or_else(PoisonError::into_inner);

        self.read_if_unread()
    }

    fn read_if_unread(&self) -> Settings {
        let settings = self.get();
        if !settings.is_unread {
            return settings;
        }

        let (mut settings, is_missing) = read_settings(&self.path);
        // there was a file, and it may have had uploading off
        if is_missing {
            settings = unreadable_settings();
        }
        if !settings.is_unread {
            self.settings.send_replace(settings.clone());
        }

        settings
    }

    /// no file existed: the first start
    pub fn was_created_now(&self) -> bool {
        self.was_created_now
    }

    pub fn get(&self) -> Settings {
        self.settings.borrow().clone()
    }

    /// follows every change
    pub fn subscribe(&self) -> watch::Receiver<Settings> {
        self.settings.subscribe()
    }

    /// changes, then writes a temp file and renames it over the old one
    pub fn update(&self, change: impl FnOnce(&mut Settings)) -> Result<Settings, String> {
        // a writer that panicked can't leave the settings half written: they are replaced whole
        let _writing = self.writing.lock().unwrap_or_else(PoisonError::into_inner);
        let mut changed = self.read_if_unread();
        if changed.is_unread {
            return Err(format!(
                "save settings to {}: it can't be read, and saving would lose what is in it",
                self.path.display()
            ));
        }

        change(&mut changed);
        write_settings(&self.path, &changed)?;
        self.settings.send_replace(changed.clone());

        Ok(changed)
    }
}

/// the settings in the file, and whether there was no file at all
fn read_settings(path: &Path) -> (Settings, bool) {
    let text = match std::fs::read_to_string(path) {
        Ok(text) => text,
        Err(error) if is_missing(&error) => return (Settings::default(), true),
        Err(error) => {
            log::warn!("read settings from {}: {error}", path.display());
            let settings = Settings {
                // open, but no text: no later try will read it either
                is_unread: error.kind() != ErrorKind::InvalidData,
                ..unreadable_settings()
            };

            return (settings, false);
        }
    };

    (parse_settings(&text), false)
}

/// also when its folder is a file, which only windows calls missing
fn is_missing(error: &std::io::Error) -> bool {
    matches!(error.kind(), ErrorKind::NotFound | ErrorKind::NotADirectory)
}

/// the player may have turned uploading off, and a match can't be made private again once it was public
fn unreadable_settings() -> Settings {
    Settings {
        uploads_matches: false,
        ..Settings::default()
    }
}

/// each field is taken on its own, so one bad field doesn't cost the others
fn parse_settings(text: &str) -> Settings {
    let defaults = Settings::default();
    let Ok(file) = serde_json::from_str::<Value>(text) else {
        return unreadable_settings();
    };

    Settings {
        overlay_position: read_field(&file, "overlayPosition", defaults.overlay_position),
        starts_with_windows: read_field(&file, "startsWithWindows", defaults.starts_with_windows),
        uploads_matches: file
            .get("uploadsMatches")
            .is_none_or(|value| *value == Value::Bool(true)),
        uploads_custom_rooms: read_field(
            &file,
            "uploadsCustomRooms",
            defaults.uploads_custom_rooms,
        ),
        is_unread: false,
    }
}

fn read_field<T: DeserializeOwned>(file: &Value, name: &str, fallback: T) -> T {
    let Some(value) = file.get(name) else {
        return fallback;
    };

    serde_json::from_value(value.clone()).unwrap_or(fallback)
}

/// a temp file, on the disk before it is renamed over the old one, so neither a crash nor a power cut leaves half a
/// file
fn write_settings(path: &Path, settings: &Settings) -> Result<(), String> {
    let describe =
        |error: &dyn std::fmt::Display| format!("save settings to {}: {error}", path.display());
    let text = serde_json::to_string_pretty(settings).map_err(|error| describe(&error))?;
    let temp_path = path.with_file_name(TEMP_FILE_NAME);

    let mut file = File::create(&temp_path).map_err(|error| describe(&error))?;
    file.write_all(text.as_bytes())
        .and_then(|()| file.sync_all())
        .map_err(|error| describe(&error))?;
    drop(file);

    std::fs::rename(&temp_path, path).map_err(|error| describe(&error))?;

    Ok(())
}

/// sends the page every change, also those it didn't make itself
pub fn forward_changes(app: &AppHandle, mut settings: watch::Receiver<Settings>) {
    let app = app.clone();

    tauri::async_runtime::spawn(async move {
        while settings.changed().await.is_ok() {
            let current = settings.borrow_and_update().clone();

            if let Err(error) =
                app.emit_to(crate::main_window::MAIN_LABEL, SETTINGS_EVENT, &current)
            {
                log::warn!("send the settings to the main window: {error}");
            }
        }
    });
}

#[tauri::command]
pub fn get_settings(store: State<'_, SettingsStore>) -> Settings {
    store.get()
}

#[tauri::command]
pub fn set_overlay_position(
    position: OverlayPosition,
    store: State<'_, SettingsStore>,
    overlay: State<'_, Arc<OverlayWindow>>,
) -> Result<Settings, String> {
    // the page's console reaches no log in release builds, so a refusal is logged here
    let settings = store
        .update(|settings| settings.overlay_position = position)
        .inspect_err(|error| log::warn!("move the overlay to {position:?}: {error}"))?;
    overlay.set_position(position);

    Ok(settings)
}

#[tauri::command]
pub fn set_uploads_matches(
    is_enabled: bool,
    store: State<'_, SettingsStore>,
) -> Result<Settings, String> {
    store
        .update(|settings| settings.uploads_matches = is_enabled)
        .inspect_err(|error| log::warn!("set uploading of matches to {is_enabled}: {error}"))
}

#[tauri::command]
pub fn set_uploads_custom_rooms(
    is_enabled: bool,
    store: State<'_, SettingsStore>,
) -> Result<Settings, String> {
    store
        .update(|settings| settings.uploads_custom_rooms = is_enabled)
        .inspect_err(|error| log::warn!("set uploading of custom rooms to {is_enabled}: {error}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn write_settings_file(directory: &Path, text: &str) {
        std::fs::write(directory.join(FILE_NAME), text).unwrap();
    }

    fn assert_defaults(settings: &Settings) {
        assert_eq!(settings.overlay_position, OverlayPosition::MiddleRight);
        assert!(settings.starts_with_windows);
        assert!(settings.uploads_matches);
        assert!(!settings.uploads_custom_rooms);
    }

    #[test]
    fn a_first_start_has_the_defaults_and_knows_it_is_the_first() {
        let directory = tempfile::tempdir().unwrap();

        let store = SettingsStore::open(directory.path());

        assert_defaults(&store.get());
        assert!(store.was_created_now());
    }

    #[test]
    fn the_start_after_the_first_is_not_a_first_start() {
        let directory = tempfile::tempdir().unwrap();
        SettingsStore::open(directory.path());

        let reopened = SettingsStore::open(directory.path());

        assert!(!reopened.was_created_now());
        assert_defaults(&reopened.get());
    }

    #[test]
    fn the_first_start_saves_the_defaults() {
        let directory = tempfile::tempdir().unwrap();

        SettingsStore::open(directory.path());

        let text = std::fs::read_to_string(directory.path().join(FILE_NAME)).unwrap();
        assert_defaults(&parse_settings(&text));
    }

    #[test]
    fn a_change_is_there_after_reopening() {
        let directory = tempfile::tempdir().unwrap();
        let store = SettingsStore::open(directory.path());

        store
            .update(|settings| {
                settings.overlay_position = OverlayPosition::BottomRight;
                settings.uploads_matches = false;
                settings.uploads_custom_rooms = true;
            })
            .unwrap();
        let reopened = SettingsStore::open(directory.path());

        assert_eq!(
            reopened.get().overlay_position,
            OverlayPosition::BottomRight
        );
        assert!(!reopened.get().uploads_matches);
        assert!(reopened.get().uploads_custom_rooms);
        assert!(!reopened.was_created_now());
    }

    #[test]
    fn a_change_reaches_who_follows_the_settings() {
        let directory = tempfile::tempdir().unwrap();
        let store = SettingsStore::open(directory.path());
        let mut followed = store.subscribe();

        store
            .update(|settings| settings.uploads_matches = false)
            .unwrap();

        assert!(followed.has_changed().unwrap());
        assert!(!followed.borrow_and_update().uploads_matches);
    }

    #[test]
    fn a_cut_off_file_falls_back_to_defaults_without_uploading() {
        let directory = tempfile::tempdir().unwrap();
        write_settings_file(directory.path(), "{\"overlayPosi");

        let store = SettingsStore::open(directory.path());
        assert_eq!(store.get(), unreadable_settings());
        store
            .update(|settings| settings.starts_with_windows = false)
            .unwrap();
        let reopened = SettingsStore::open(directory.path());

        assert!(!store.was_created_now());
        assert!(!reopened.get().starts_with_windows);
        assert_eq!(
            reopened.get().overlay_position,
            OverlayPosition::MiddleRight
        );
    }

    #[test]
    fn a_file_that_opens_only_after_a_while_is_kept_and_read() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join(FILE_NAME);
        // a folder in its place can't be opened as a file, but isn't missing either
        std::fs::create_dir(&path).unwrap();
        let store = SettingsStore::open(directory.path());
        assert!(store.get().is_unread);
        assert!(!store.get().uploads_matches);
        assert!(store
            .update(|settings| settings.starts_with_windows = false)
            .is_err());

        std::fs::remove_dir(&path).unwrap();
        write_settings_file(directory.path(), r#"{"overlayPosition":"center"}"#);

        let saved = store
            .update(|settings| settings.starts_with_windows = false)
            .unwrap();
        assert_eq!(saved.overlay_position, OverlayPosition::Center);
        assert!(saved.uploads_matches);
        assert!(!saved.starts_with_windows);
    }

    #[test]
    fn a_file_that_goes_missing_while_it_is_held_leaves_uploading_off() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join(FILE_NAME);
        std::fs::create_dir(&path).unwrap();
        let store = SettingsStore::open(directory.path());

        std::fs::remove_dir(&path).unwrap();

        assert_eq!(store.read_again(), unreadable_settings());
        assert!(!store.get().is_unread);
    }

    #[test]
    fn reading_again_tells_who_follows_the_settings() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join(FILE_NAME);
        std::fs::create_dir(&path).unwrap();
        let store = SettingsStore::open(directory.path());
        let mut followed = store.subscribe();
        assert!(store.read_again().is_unread);

        std::fs::remove_dir(&path).unwrap();
        write_settings_file(directory.path(), "{}");
        store.read_again();

        assert!(followed.has_changed().unwrap());
        assert!(followed.borrow_and_update().uploads_matches);
    }

    #[test]
    fn a_field_from_a_newer_version_is_ignored_and_the_rest_kept() {
        let directory = tempfile::tempdir().unwrap();
        write_settings_file(
            directory.path(),
            r#"{"overlayPosition":"center","replayFolder":"C:\\x"}"#,
        );

        let settings = SettingsStore::open(directory.path()).get();

        assert_eq!(settings.overlay_position, OverlayPosition::Center);
        assert!(settings.starts_with_windows);
    }

    #[test]
    fn uploading_is_on_until_a_file_says_or_hides_otherwise() {
        let is_on = |text: &str| parse_settings(text).uploads_matches;

        assert!(is_on("{}"));
        assert!(is_on(r#"{"uploadsMatches":true}"#));
        assert!(!is_on(r#"{"uploadsMatches":false}"#));
        assert!(!is_on(r#"{"uploadsMatches":"no"}"#));
        assert!(!is_on(""));
        assert!(!is_on("\0\0\0\0"));
    }

    #[test]
    fn a_position_this_version_does_not_know_becomes_the_default_and_keeps_the_rest() {
        let directory = tempfile::tempdir().unwrap();
        write_settings_file(
            directory.path(),
            r#"{"overlayPosition":"underTheHud","startsWithWindows":false}"#,
        );

        let settings = SettingsStore::open(directory.path()).get();

        assert_eq!(settings.overlay_position, OverlayPosition::MiddleRight);
        assert!(!settings.starts_with_windows);
    }

    #[test]
    fn a_missing_folder_is_made_on_open() {
        let directory = tempfile::tempdir().unwrap();
        let folder = directory.path().join("com.brawltome.overlay");

        let store = SettingsStore::open(&folder);
        let saved = store.update(|settings| settings.starts_with_windows = false);

        assert!(saved.is_ok(), "{saved:?}");
        assert!(store.was_created_now());
    }

    #[test]
    fn a_folder_that_cannot_be_made_still_opens() {
        let directory = tempfile::tempdir().unwrap();
        let file = directory.path().join("a-file");
        std::fs::write(&file, "").unwrap();

        let store = SettingsStore::open(&file.join("config"));
        let message = store
            .update(|settings| settings.starts_with_windows = false)
            .unwrap_err();

        assert_eq!(store.get(), unreadable_settings());
        assert!(message.contains("save settings to"), "{message}");
    }

    #[cfg(unix)]
    #[test]
    fn uploading_stays_off_when_the_first_settings_cannot_be_saved() {
        use std::os::unix::fs::PermissionsExt;

        let directory = tempfile::tempdir().unwrap();
        let read_only = std::fs::Permissions::from_mode(0o500);
        std::fs::set_permissions(directory.path(), read_only).unwrap();

        let store = SettingsStore::open(directory.path());

        assert!(store.was_created_now());
        assert!(!store.get().uploads_matches);
    }

    #[test]
    fn a_failed_write_says_where() {
        let directory = tempfile::tempdir().unwrap();
        let folder = directory.path().join("config");
        std::fs::create_dir(&folder).unwrap();
        let store = SettingsStore::open(&folder);
        std::fs::remove_dir_all(&folder).unwrap();

        let result = store.update(|settings| settings.starts_with_windows = false);

        let message = result.unwrap_err();
        assert!(message.contains("save settings to"), "{message}");
        assert!(store.get().starts_with_windows);
    }
}
