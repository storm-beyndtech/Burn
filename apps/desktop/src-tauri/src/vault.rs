//! Keeps one secret between runs, in the system's own password store (ADR-058): on Windows, in
//! Credential Manager, for this user of this computer only. Elsewhere there is none yet.

/// Where the app keeps the RPC URL. Under the app's own name, so a copy of it with another name has
/// its own.
pub struct Vault {
    #[cfg_attr(not(windows), expect(dead_code))]
    app: String,
}

impl Vault {
    /// Whether anything can be kept here at all.
    pub const KEEPS: bool = cfg!(windows);

    pub fn new(app: impl Into<String>) -> Self {
        Self { app: app.into() }
    }
}

#[cfg(windows)]
impl Vault {
    fn entry(&self) -> keyring_core::Result<keyring_core::Entry> {
        use keyring_core::api::CredentialStoreApi;
        // Left to itself it would follow the user to other machines of their company's network.
        let here = std::collections::HashMap::from([("persistence", "Local")]);
        windows_native_keyring_store::Store::new()?.build(&self.app, "rpc-url", Some(&here))
    }

    pub fn read(&self) -> Option<String> {
        self.entry().ok()?.get_password().ok()
    }

    /// Keeps it in place of what was there. False when the store won't have it, and then nothing old
    /// is left to come back.
    pub fn keep(&self, secret: &str) -> bool {
        let kept = self
            .entry()
            .is_ok_and(|entry| entry.set_password(secret).is_ok());
        if !kept {
            self.forget();
        }
        kept
    }

    /// True once there is nothing here.
    pub fn forget(&self) -> bool {
        self.entry().is_ok_and(|entry| {
            matches!(
                entry.delete_credential(),
                Ok(()) | Err(keyring_core::Error::NoEntry)
            )
        })
    }
}

#[cfg(not(windows))]
impl Vault {
    pub fn read(&self) -> Option<String> {
        None
    }
    pub fn keep(&self, _: &str) -> bool {
        false
    }
    pub fn forget(&self) -> bool {
        true
    }
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;

    #[test]
    fn keeps_a_secret_for_this_app_until_it_is_forgotten() {
        let name = format!("burn-test-vault-{}", std::process::id());
        let (vault, other) = (Vault::new(&name), Vault::new(format!("{name}-other")));
        assert_eq!(vault.read(), None);
        assert!(vault.keep("first") && vault.keep("second"));
        // As the next run finds it.
        assert_eq!(Vault::new(&name).read().as_deref(), Some("second"));
        assert_eq!(other.read(), None);
        let attributes = vault.entry().unwrap().get_attributes().unwrap();
        assert_eq!(attributes["persistence"], "Local");
        // Longer than the store takes: refused, and the old one doesn't come back.
        assert!(!vault.keep(&"x".repeat(10_000)));
        assert_eq!(vault.read(), None);
        assert!(vault.keep("third") && vault.forget() && vault.forget());
        assert_eq!(vault.read(), None);
    }
}
