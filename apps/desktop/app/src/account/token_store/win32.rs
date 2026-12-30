//! one generic credential, listed in the Credential Manager by its target name, with the account's name as its user
//! name

use std::ffi::OsStr;
use std::io;
use std::os::windows::ffi::OsStrExt;
use std::ptr::null_mut;

use windows_sys::Win32::Foundation::ERROR_NOT_FOUND;
use windows_sys::Win32::Security::Credentials::{
    CredDeleteW, CredFree, CredReadW, CredWriteW, CREDENTIALW, CRED_PERSIST_LOCAL_MACHINE,
    CRED_TYPE_GENERIC,
};

use super::{StoredAccount, TokenStore};
use crate::account::Token;

pub struct CredentialManager {
    target_name: &'static str,
}

impl CredentialManager {
    pub fn new(target_name: &'static str) -> Self {
        Self { target_name }
    }
}

impl TokenStore for CredentialManager {
    fn load(&self) -> Result<Option<StoredAccount>, String> {
        let target_name = to_wide(self.target_name);
        let mut credential: *mut CREDENTIALW = null_mut();

        // SAFETY: the name ends in a zero, and `credential` is a valid place for the pointer windows hands out
        let was_read =
            unsafe { CredReadW(target_name.as_ptr(), CRED_TYPE_GENERIC, 0, &mut credential) };
        if was_read == 0 {
            return unless_not_found("read the sign-in").map(|()| None);
        }

        // SAFETY: a read that succeeded points to a credential that is ours until CredFree
        let account = unsafe { read_account(&*credential) };
        // SAFETY: from CredReadW, freed once, and nothing borrows from it any more
        unsafe { CredFree(credential.cast()) };

        // no token is what a sign-out leaves behind when windows won't delete it
        account.map(|account| Some(account).filter(|account| !account.token.as_str().is_empty()))
    }

    fn save(&self, account: &StoredAccount) -> Result<(), String> {
        let mut target_name = to_wide(self.target_name);
        let mut user_name = to_wide(&account.name);
        let mut token = account.token.as_str().as_bytes().to_vec();
        let token_size = u32::try_from(token.len())
            .map_err(|_| "save the sign-in: its token is too long".to_string())?;

        let credential = CREDENTIALW {
            Type: CRED_TYPE_GENERIC,
            TargetName: target_name.as_mut_ptr(),
            UserName: user_name.as_mut_ptr(),
            CredentialBlob: token.as_mut_ptr(),
            CredentialBlobSize: token_size,
            // for this user on this pc, and not on the others a roaming profile reaches
            Persist: CRED_PERSIST_LOCAL_MACHINE,
            // SAFETY: all zero is a valid value for each field left out
            ..unsafe { std::mem::zeroed() }
        };

        // SAFETY: every pointer in it is to a buffer that outlives the call
        let was_written = unsafe { CredWriteW(&credential, 0) };
        if was_written == 0 {
            return Err(last_error("save the sign-in"));
        }

        Ok(())
    }

    fn clear(&self) -> Result<(), String> {
        let target_name = to_wide(self.target_name);

        // SAFETY: the name ends in a zero
        let was_deleted = unsafe { CredDeleteW(target_name.as_ptr(), CRED_TYPE_GENERIC, 0) };
        if was_deleted != 0 {
            return Ok(());
        }

        unless_not_found("forget the sign-in").or_else(|error| {
            log::warn!("{error}; emptying it instead");

            self.save(&StoredAccount {
                name: String::new(),
                token: Token::new(String::new()),
            })
        })
    }
}

/// # Safety
/// the credential's pointers have to be as windows filled them in
unsafe fn read_account(credential: &CREDENTIALW) -> Result<StoredAccount, String> {
    let blob = if credential.CredentialBlob.is_null() {
        &[]
    } else {
        std::slice::from_raw_parts(
            credential.CredentialBlob,
            credential.CredentialBlobSize as usize,
        )
    };
    let token = String::from_utf8(blob.to_vec())
        .map_err(|_| "read the sign-in: its token is no text".to_string())?;

    Ok(StoredAccount {
        name: from_wide(credential.UserName),
        token: Token::new(token),
    })
}

fn to_wide(text: &str) -> Vec<u16> {
    // a zero inside would end the text early
    OsStr::new(&text.replace('\0', ""))
        .encode_wide()
        .chain([0])
        .collect()
}

/// # Safety
/// null, or a text that ends in a zero
unsafe fn from_wide(text: *const u16) -> String {
    if text.is_null() {
        return String::new();
    }

    let mut length = 0;
    while *text.add(length) != 0 {
        length += 1;
    }

    String::from_utf16_lossy(std::slice::from_raw_parts(text, length))
}

fn unless_not_found(action: &str) -> Result<(), String> {
    let error = io::Error::last_os_error();
    if error.raw_os_error() == Some(ERROR_NOT_FOUND as i32) {
        return Ok(());
    }

    Err(format!("{action}: {error}"))
}

fn last_error(action: &str) -> String {
    format!("{action}: {}", io::Error::last_os_error())
}

#[cfg(test)]
mod tests {
    use super::*;

    // the only test that touches the credential, so it can't meet another one
    #[test]
    fn a_saved_account_is_read_back_and_forgotten() {
        let store = CredentialManager::new("BrawlTome test");
        store.clear().unwrap();
        assert_eq!(store.load(), Ok(None));

        for name in ["Ada", "Ünï 🎮"] {
            let account = StoredAccount {
                name: name.to_string(),
                token: Token::new("t".repeat(43)),
            };

            store.save(&account).unwrap();
            assert_eq!(store.load(), Ok(Some(account)));
        }

        let emptied = StoredAccount {
            name: String::new(),
            token: Token::new(String::new()),
        };
        store.save(&emptied).unwrap();
        assert_eq!(store.load(), Ok(None));

        store.clear().unwrap();
        store.clear().unwrap();
        assert_eq!(store.load(), Ok(None));
    }
}
