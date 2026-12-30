//! the folder the game writes its replays to

use std::fs::DirEntry;
use std::io;
use std::path::Path;
use std::time::UNIX_EPOCH;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FoundReplay {
    pub file_name: String,
    /// which is when the match ended
    pub modified_ms: u64,
    pub size_bytes: u64,
}

/// the replays changed at or after a time, oldest first. only the folder's list is read, no file is opened
pub fn find_replays(folder: &Path, since_ms: u64) -> io::Result<Vec<FoundReplay>> {
    let entries = match std::fs::read_dir(folder) {
        Ok(entries) => entries,
        // the game makes it with its first replay
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(error) => return Err(error),
    };

    let mut found: Vec<FoundReplay> = entries
        .flatten()
        .filter_map(|entry| read_entry(&entry))
        .filter(|replay| replay.modified_ms >= since_ms)
        .collect();
    found.sort_by_key(|replay| replay.modified_ms);

    Ok(found)
}

/// none for anything but a replay, and for one that is gone by now
fn read_entry(entry: &DirEntry) -> Option<FoundReplay> {
    let file_name = entry.file_name().into_string().ok()?;
    let extension = Path::new(&file_name).extension()?;
    if !extension.eq_ignore_ascii_case("replay") {
        return None;
    }

    let metadata = entry
        .metadata()
        .ok()
        .filter(|metadata| metadata.is_file())?;
    let modified = metadata.modified().ok()?.duration_since(UNIX_EPOCH).ok()?;

    Some(FoundReplay {
        file_name,
        modified_ms: u64::try_from(modified.as_millis()).ok()?,
        size_bytes: metadata.len(),
    })
}

#[cfg(test)]
mod tests {
    use std::fs::File;
    use std::time::Duration;

    use super::*;

    fn write(folder: &Path, name: &str, modified_ms: u64) {
        let path = folder.join(name);
        std::fs::write(&path, "123").unwrap();

        let modified = UNIX_EPOCH + Duration::from_millis(modified_ms);
        let file = File::options().write(true).open(&path).unwrap();
        file.set_modified(modified).unwrap();
    }

    #[test]
    fn finds_the_replays_since_a_time_oldest_first() {
        let folder = tempfile::tempdir().unwrap();
        write(folder.path(), "[11.02] Mammoth (2).replay", 3_000_000);
        write(folder.path(), "[11.02] Mammoth (1).REPLAY", 2_000_000);
        write(folder.path(), "[11.02] Mammoth.replay", 1_999_000);
        write(folder.path(), "notes.txt", 3_000_000);
        std::fs::create_dir(folder.path().join("old.replay")).unwrap();

        let found = find_replays(folder.path(), 2_000_000).unwrap();

        let expected = [
            ("[11.02] Mammoth (1).REPLAY", 2_000_000),
            ("[11.02] Mammoth (2).replay", 3_000_000),
        ]
        .map(|(file_name, modified_ms)| FoundReplay {
            file_name: file_name.to_string(),
            modified_ms,
            size_bytes: 3,
        });
        assert_eq!(found, expected);
    }

    #[test]
    fn a_missing_folder_has_no_replays() {
        let folder = tempfile::tempdir().unwrap();

        let found = find_replays(&folder.path().join("BrawlhallaReplays"), 0);

        assert_eq!(found.unwrap(), []);
    }
}
