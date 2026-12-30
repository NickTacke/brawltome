//! uploads the player's matches: finds the replays the game writes, sends them between matches, and follows each until
//! it has its match page

mod client;
mod clock;
mod queue;
mod replay_file;
mod replay_folder;
mod runner;

pub use client::{ReplayAnswer, ReplayToSend, UploadApi, UploadClient, UploadFailure};
pub use queue::{QueuedReplay, ReplayState, UploadQueue};
pub use runner::{spawn, UploadPorts};
