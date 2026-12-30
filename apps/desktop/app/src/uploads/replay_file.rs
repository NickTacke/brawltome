//! what a `.replay` file says about itself: whether the game finished writing it, and where the match was played

use flate2::{Decompress, FlushDecompress, Status};

/// the game hides the unpacked bytes behind this key, unchanged from patch 8.03 to 11.02
const MASK: [u8; 64] = [
    0x6b, 0x10, 0xde, 0x3c, 0x44, 0x4b, 0xd1, 0x46, 0xa0, 0x10, 0x52, 0xc1, 0xb2, 0x31, 0xd3, 0x6a,
    0xfb, 0xac, 0x11, 0xde, 0x06, 0x68, 0x08, 0x78, 0x8c, 0xd5, 0xb3, 0xf9, 0x6a, 0x40, 0xd6, 0x13,
    0x0c, 0xae, 0x9d, 0xc5, 0xd4, 0x6b, 0x54, 0x72, 0xfc, 0x57, 0x5d, 0x1a, 0x06, 0x73, 0xc2, 0x51,
    0x4b, 0xb0, 0xc9, 0x8c, 0x78, 0x04, 0x11, 0x7a, 0xef, 0x74, 0x3e, 0x46, 0x39, 0xa0, 0xc7, 0xa6,
];

/// a real one unpacks to well under 1 MB
const MAX_UNPACKED_BYTES: usize = 32 * 1024 * 1024;
const FIRST_UNPACKED_BYTES: usize = 256 * 1024;

const HEADER_SECTION: u32 = 3;
const QUEUE_NAME_START: &[u8] = b"PlaylistType_";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ReplayKind {
    /// ranked or not, against whoever the game found
    Queue,
    CustomRoom,
    /// a patch may have changed the format, so nothing is assumed
    Unknown,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum UnreadableReplay {
    /// the game may still be writing it
    CutOff,
    NotAReplay,
}

pub fn read_replay_kind(file: &[u8]) -> Result<ReplayKind, UnreadableReplay> {
    let mut bytes = unpack(file)?;

    for (byte, mask) in bytes.iter_mut().zip(MASK.iter().cycle()) {
        *byte ^= mask;
    }

    Ok(kind_in_header(&bytes).unwrap_or(ReplayKind::Unknown))
}

/// a zlib stream says where it ends, so a file the game is still writing never gets there
fn unpack(file: &[u8]) -> Result<Vec<u8>, UnreadableReplay> {
    let mut decoder = Decompress::new(true);
    let mut unpacked = Vec::with_capacity(FIRST_UNPACKED_BYTES);

    loop {
        let read_before = decoder.total_in();
        let rest = &file[usize::try_from(read_before).unwrap_or(file.len())..];
        let status = decoder
            .decompress_vec(rest, &mut unpacked, FlushDecompress::None)
            .map_err(|_| UnreadableReplay::NotAReplay)?;

        if status == Status::StreamEnd {
            return Ok(unpacked);
        }
        if unpacked.len() >= MAX_UNPACKED_BYTES {
            return Err(UnreadableReplay::NotAReplay);
        }

        // room left over means it wants more input, and there is none
        if unpacked.len() < unpacked.capacity() {
            return Err(UnreadableReplay::CutOff);
        }
        unpacked.reserve(unpacked.capacity());
    }
}

/// version (32 bits), section (4), match seed (32), playlist id (32), and for a queue its name: its length (16), then
/// its letters
fn kind_in_header(bytes: &[u8]) -> Option<ReplayKind> {
    let mut bits = Bits { bytes, position: 0 };
    let _version = bits.read(32)?;
    let section = bits.read(4)?;
    let _match_seed = bits.read(32)?;
    let playlist_id = bits.read(32)?;

    if section != HEADER_SECTION {
        return None;
    }
    if playlist_id == 0 {
        return Some(ReplayKind::CustomRoom);
    }

    let _name_length = bits.read(16)?;
    for letter in QUEUE_NAME_START {
        if bits.read(8)? != u32::from(*letter) {
            return None;
        }
    }

    Some(ReplayKind::Queue)
}

/// numbers packed without gaps, highest bit first
struct Bits<'a> {
    bytes: &'a [u8],
    position: usize,
}

impl Bits<'_> {
    fn read(&mut self, count: usize) -> Option<u32> {
        let mut value = 0;

        for _ in 0..count {
            let byte = self.bytes.get(self.position / 8)?;
            let bit = byte >> (7 - self.position % 8) & 1;
            value = value << 1 | u32::from(bit);
            self.position += 1;
        }

        Some(value)
    }
}

#[cfg(test)]
pub mod test_files {
    use std::io::Write;

    use flate2::write::ZlibEncoder;
    use flate2::Compression;

    use super::MASK;

    /// a file with only the header the game writes
    pub fn replay(section: u32, playlist_id: u32, playlist_name: &str) -> Vec<u8> {
        let mut bits = Vec::new();
        let mut push = |value: u32, count: u32| {
            bits.extend((0..count).rev().map(|shift| value >> shift & 1 == 1));
        };

        push(273, 32);
        push(section, 4);
        push(0x1234_5678, 32);
        push(playlist_id, 32);
        if playlist_id != 0 {
            push(playlist_name.len() as u32, 16);
            for letter in playlist_name.bytes() {
                push(u32::from(letter), 8);
            }
        }
        push(1, 1);

        let masked: Vec<u8> = bits
            .chunks(8)
            .map(|chunk| {
                chunk.iter().enumerate().fold(0, |byte, (index, is_set)| {
                    byte | u8::from(*is_set) << (7 - index)
                })
            })
            .zip(MASK.iter().cycle())
            .map(|(byte, mask): (u8, &u8)| byte ^ mask)
            .collect();
        let mut packed = ZlibEncoder::new(Vec::new(), Compression::default());
        packed.write_all(&masked).unwrap();

        packed.finish().unwrap()
    }

    pub fn ranked() -> Vec<u8> {
        replay(3, 6, "PlaylistType_1v1Ranked_DisplayName")
    }

    pub fn custom_room() -> Vec<u8> {
        replay(3, 0, "")
    }
}

#[cfg(test)]
mod tests {
    use super::test_files::{custom_room, ranked, replay};
    use super::*;

    #[test]
    fn a_queue_is_known_by_its_name_and_a_custom_room_by_having_none() {
        let unranked = replay(3, 108, "PlaylistType_FreeForAll_DisplayName");

        assert_eq!(read_replay_kind(&ranked()), Ok(ReplayKind::Queue));
        assert_eq!(read_replay_kind(&unranked), Ok(ReplayKind::Queue));
        assert_eq!(read_replay_kind(&custom_room()), Ok(ReplayKind::CustomRoom));
    }

    #[test]
    fn a_header_that_reads_differently_is_unknown() {
        let other_section = replay(4, 6, "PlaylistType_1v1Ranked_DisplayName");
        let other_name = replay(3, 6, "Something else, and long enough");

        assert_eq!(read_replay_kind(&other_section), Ok(ReplayKind::Unknown));
        assert_eq!(read_replay_kind(&other_name), Ok(ReplayKind::Unknown));
    }

    #[test]
    fn a_file_is_only_read_once_it_is_whole() {
        let whole = ranked();

        for length in 0..whole.len() {
            assert_eq!(
                read_replay_kind(&whole[..length]),
                Err(UnreadableReplay::CutOff),
                "{length} of {} bytes",
                whole.len()
            );
        }
    }

    #[test]
    fn a_long_replay_unpacks_whole() {
        // more than the first room given to it
        let mut packed = flate2::write::ZlibEncoder::new(Vec::new(), flate2::Compression::fast());
        std::io::Write::write_all(&mut packed, &vec![7; 3 * FIRST_UNPACKED_BYTES]).unwrap();

        let unpacked = unpack(&packed.finish().unwrap()).unwrap();

        assert_eq!(unpacked.len(), 3 * FIRST_UNPACKED_BYTES);
    }

    #[test]
    fn another_kind_of_file_is_no_replay() {
        assert_eq!(
            read_replay_kind(b"not a replay at all"),
            Err(UnreadableReplay::NotAReplay)
        );
    }
}
