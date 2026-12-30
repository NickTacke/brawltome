//! the time of day, which files and the saved list go by

use std::time::{SystemTime, UNIX_EPOCH};

/// uploading came with 0.3.0, so an earlier time (2026-12-30) is a clock that isn't set yet, as with an empty battery
const UPLOADING_EXISTS_SINCE_MS: u64 = 1_798_588_800_000;

/// none while the pc's clock can't be right
pub fn trusted_epoch_ms_now() -> Option<u64> {
    trusted(epoch_ms_now())
}

fn trusted(now_ms: u64) -> Option<u64> {
    (now_ms >= UPLOADING_EXISTS_SINCE_MS).then_some(now_ms)
}

pub fn epoch_ms_now() -> u64 {
    let since_epoch = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();

    u64::try_from(since_epoch.as_millis()).unwrap_or(u64::MAX)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_clock_from_before_uploading_existed_is_not_trusted() {
        let start_of_2020_ms = 1_577_836_800_000;
        let start_of_2027_ms = 1_798_761_600_000;

        assert_eq!(trusted(start_of_2020_ms), None);
        assert_eq!(trusted(start_of_2027_ms), Some(start_of_2027_ms));
    }
}
