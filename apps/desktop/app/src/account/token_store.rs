//! where the token stays between two starts: the Windows Credential Manager, which keeps it encrypted for this user

use super::Token;

#[cfg(windows)]
mod win32;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StoredAccount {
    pub name: String,
    pub token: Token,
}

pub trait TokenStore: Send + Sync + 'static {
    fn load(&self) -> Result<Option<StoredAccount>, String>;
    fn save(&self, account: &StoredAccount) -> Result<(), String>;
    /// fine when there is none
    fn clear(&self) -> Result<(), String>;
}

/// a build in development must not send its server the installed app's token
#[cfg(windows)]
const TARGET_NAME: &str = if cfg!(debug_assertions) {
    "BrawlTome development"
} else {
    "BrawlTome"
};

#[cfg(windows)]
pub fn system_token_store() -> impl TokenStore {
    win32::CredentialManager::new(TARGET_NAME)
}

/// other systems only run the app in development, where signing in again after a restart is fine
#[cfg(not(windows))]
pub fn system_token_store() -> impl TokenStore {
    Forgetful
}

#[cfg(not(windows))]
struct Forgetful;

#[cfg(not(windows))]
impl TokenStore for Forgetful {
    fn load(&self) -> Result<Option<StoredAccount>, String> {
        Ok(None)
    }

    fn save(&self, _account: &StoredAccount) -> Result<(), String> {
        Ok(())
    }

    fn clear(&self) -> Result<(), String> {
        Ok(())
    }
}
