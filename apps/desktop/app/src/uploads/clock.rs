//! the time of day, which files and the saved list go by

use std::time::{SystemTime, UNIX_EPOCH};

pub fn epoch_ms_now() -> u64 {
    let since_epoch = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();

    u64::try_from(since_epoch.as_millis()).unwrap_or(u64::MAX)
}
