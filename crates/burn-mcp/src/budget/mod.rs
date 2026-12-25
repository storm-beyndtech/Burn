//! BW-10-04: what one agent run may spend and which groups of tools it has. A run is one start of
//! the server.

use std::cell::Cell;

use burn_chain_solana::Transport;

use crate::tools::Group;

/// What a run may spend. A limit is never passed: the request that would pass it isn't sent.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Limits {
    pub requests: u64,
    pub credits: Option<u64>,
    /// What the user's provider charges for one request, in its credits.
    pub credits_per_request: u64,
}

impl Default for Limits {
    fn default() -> Self {
        Self {
            requests: 200,
            credits: None,
            credits_per_request: 1,
        }
    }
}

/// The groups of tools a run has. All of them, unless one is switched off.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Capabilities {
    off: Vec<Group>,
}

impl Capabilities {
    pub fn switch_off(&mut self, group: Group) {
        if !self.allows(group) {
            return;
        }
        self.off.push(group);
    }

    pub fn allows(&self, group: Group) -> bool {
        !self.off.contains(&group)
    }
}

/// The endpoint with a meter on it. Every request a run makes goes through here.
pub struct Metered<T> {
    inner: T,
    limits: Limits,
    sent: Cell<u64>,
    /// Whether a request was held back since [`Metered::take_stop`] last asked.
    stopped: Cell<bool>,
}

impl<T> Metered<T> {
    pub fn new(inner: T, limits: Limits) -> Self {
        Self {
            inner,
            limits,
            sent: Cell::new(0),
            stopped: Cell::new(false),
        }
    }

    /// Requests sent so far. One the transport had to retry counts once.
    pub fn sent(&self) -> u64 {
        self.sent.get()
    }

    /// Requests the run can still send.
    pub fn left(&self) -> u64 {
        let by_count = self.limits.requests.saturating_sub(self.sent());
        let price = self.limits.credits_per_request;
        match self.limits.credits {
            Some(credits) if price > 0 => {
                by_count.min((credits / price).saturating_sub(self.sent()))
            }
            _ => by_count,
        }
    }

    /// Why a request was held back, if one was.
    pub fn take_stop(&self) -> Option<String> {
        self.stopped.take().then(|| self.spent())
    }

    fn spent(&self) -> String {
        if self.sent() >= self.limits.requests {
            return format!(
                "The run's budget of {} requests is spent.",
                self.limits.requests
            );
        }
        format!(
            "The run's budget of {} credits is spent.",
            self.limits.credits.unwrap_or(0)
        )
    }
}

impl<T: Transport> Transport for Metered<T> {
    async fn post(&self, body: &[u8]) -> Result<Vec<u8>, String> {
        if self.left() == 0 {
            self.stopped.set(true);
            return Err(self.spent());
        }
        self.sent.set(self.sent() + 1);
        self.inner.post(body).await
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn left(requests: u64, credits: Option<u64>, credits_per_request: u64, sent: u64) -> u64 {
        let meter = Metered::new(
            (),
            Limits {
                requests,
                credits,
                credits_per_request,
            },
        );
        meter.sent.set(sent);
        meter.left()
    }

    #[test]
    fn the_tighter_limit_wins_and_part_of_a_request_isnt_one() {
        assert_eq!(left(200, None, 1, 0), 200);
        assert_eq!(left(200, None, 1, 200), 0);
        assert_eq!(left(200, Some(35), 10, 0), 3);
        assert_eq!(left(200, Some(35), 10, 3), 0);
        assert_eq!(left(2, Some(1000), 10, 1), 1);
        assert_eq!(left(200, Some(0), 1, 0), 0);
        // Free requests are only counted.
        assert_eq!(left(200, Some(0), 0, 5), 195);
    }

    #[test]
    fn switching_a_group_off_twice_is_once() {
        let mut capabilities = Capabilities::default();
        assert!(capabilities.allows(Group::Fetch));
        capabilities.switch_off(Group::Fetch);
        capabilities.switch_off(Group::Fetch);
        assert!(!capabilities.allows(Group::Fetch));
        assert!(capabilities.allows(Group::Read));
        assert_eq!(capabilities.off.len(), 1);
    }
}
