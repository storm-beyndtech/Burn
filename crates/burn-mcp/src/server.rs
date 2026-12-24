//! One agent run on one case: the case folder, the way to the chain, and what each call did.

use std::cell::Cell;
use std::path::PathBuf;
use std::time::Duration;

use burn_chain_solana::{SolanaAdapter, Transport};
use burn_cli::{genesis_hash, resolve_network};
use burn_core::cache::{CachePolicy, ReceiptCache};
use burn_core::case::CaseFolder;
use burn_core::receipt::{Json, Sha256Digest};

use crate::clock;
use crate::tools::{self, Outcome, Tool, ToolError};

/// How a server is set up. The endpoint isn't in it: the transport holds that.
#[derive(Debug, Clone)]
pub struct Config {
    pub case: PathBuf,
    pub network: Option<String>,
    pub finality: String,
    /// The receipt cache, or `None` to read the chain every time.
    pub cache: Option<PathBuf>,
    /// The id every call and proposal of this run carries.
    pub run: String,
    /// The longest one call may take.
    pub deadline: Duration,
    /// Stamps calls and proposals.
    pub clock: fn() -> String,
}

impl Config {
    pub fn new(case: impl Into<PathBuf>) -> Self {
        let now = clock::now();
        Self {
            case: case.into(),
            network: None,
            finality: "finalized".into(),
            cache: None,
            run: run_id(&now, std::process::id()),
            deadline: Duration::from_secs(120),
            clock: clock::now,
        }
    }
}

/// `run-20261227T120411120-3fa1`: when the run began, and four digits that keep two servers started
/// in the same millisecond apart.
fn run_id(now: &str, process: u32) -> String {
    let when: String = now
        .chars()
        .filter(|c| c.is_ascii_digit() || *c == 'T')
        .collect();
    let apart = Sha256Digest::of(format!("{now} {process}").as_bytes()).to_hex();
    format!("run-{when}-{}", &apart[..4])
}

/// How a call ended, as `agent-runs.jsonl` names it (BW-10-01).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RunResult {
    Ok,
    /// Every chain read it needed was already in the receipt cache.
    Cached,
    Error,
    Timeout,
    /// The server is set up not to do this.
    Refused,
}

impl RunResult {
    pub fn answered(self) -> bool {
        matches!(self, RunResult::Ok | RunResult::Cached)
    }

    pub fn as_str(self) -> &'static str {
        match self {
            RunResult::Ok => "ok",
            RunResult::Cached => "cached",
            RunResult::Error => "error",
            RunResult::Timeout => "timeout",
            RunResult::Refused => "refused",
        }
    }
}

/// What one tool call did.
#[derive(Debug, Clone)]
pub struct Report {
    pub tool: &'static str,
    pub arguments: Json,
    pub start: String,
    pub end: String,
    pub result: RunResult,
    /// Why, in the server's own words, when it didn't answer.
    pub reason: Option<String>,
    /// What the agent gets back.
    pub value: Json,
    /// The receipts it touched, as `sha256:` digests.
    pub receipts: Vec<String>,
    /// The proposals it made.
    pub produced: Vec<String>,
    /// Requests sent to the endpoint.
    pub requests: u64,
}

/// Counts the requests that go out, so a call answered from the cache can say so.
pub(crate) struct Counted<T> {
    inner: T,
    sent: Cell<u64>,
}

impl<T: Transport> Transport for Counted<T> {
    async fn post(&self, body: &[u8]) -> Result<Vec<u8>, String> {
        self.sent.set(self.sent.get() + 1);
        self.inner.post(body).await
    }
}

pub struct Server<T> {
    pub(crate) config: Config,
    pub(crate) folder: CaseFolder,
    pub(crate) transport: Option<Counted<T>>,
    /// The cluster, once the endpoint has named it.
    network: Option<String>,
    /// Whether a client of an earlier revision has sent `initialize`.
    pub(crate) shook_hands: bool,
}

impl<T: Transport> Server<T> {
    /// A server on `config.case`. Without a transport the chain tools refuse.
    pub fn new(config: Config, transport: Option<T>) -> Self {
        Self {
            folder: CaseFolder::new(&config.case),
            transport: transport.map(|inner| Counted {
                inner,
                sent: Cell::new(0),
            }),
            config,
            network: None,
            shook_hands: false,
        }
    }

    fn sent(&self) -> u64 {
        self.transport.as_ref().map_or(0, |t| t.sent.get())
    }

    /// Runs one tool. It always reports: a failure is a result too.
    pub async fn call(&mut self, tool: &'static Tool, arguments: Json) -> Report {
        let start = (self.config.clock)();
        let before = self.sent();
        let deadline = self.config.deadline;
        let ran = tokio::time::timeout(deadline, tools::run(self, tool, arguments.clone())).await;
        let requests = self.sent() - before;
        let outcome = ran.unwrap_or_else(|_| {
            Err(ToolError::Timeout(format!(
                "The call took longer than {} s.",
                deadline.as_secs()
            )))
        });
        let end = (self.config.clock)();
        let (result, reason, value, receipts, produced) = match outcome {
            Ok(Outcome {
                value,
                receipts,
                produced,
                read_chain,
            }) => {
                let result = if read_chain && requests == 0 {
                    RunResult::Cached
                } else {
                    RunResult::Ok
                };
                (result, None, value, receipts, produced)
            }
            Err(error) => (
                error.result(),
                Some(error.reason().to_string()),
                error.to_json(),
                Vec::new(),
                Vec::new(),
            ),
        };
        Report {
            tool: tool.name,
            arguments,
            start,
            end,
            result,
            reason,
            value,
            receipts,
            produced,
            requests,
        }
    }

    /// The chain, read through the cache. The first use asks the endpoint which cluster it serves,
    /// so no receipt is ever labelled with the wrong one.
    pub(crate) async fn chain(&mut self) -> Result<SolanaAdapter<&Counted<T>>, ToolError> {
        let Some(transport) = &self.transport else {
            return Err(ToolError::Refused(
                "No RPC endpoint is set up, so nothing can be fetched.".into(),
            ));
        };
        let network = match &self.network {
            Some(network) => network.clone(),
            None => {
                let genesis = genesis_hash(transport).await.map_err(|why| {
                    ToolError::chain("The endpoint didn't say which cluster it serves.", why)
                })?;
                let network =
                    resolve_network(self.config.network.as_deref(), &genesis).map_err(|why| {
                        ToolError::chain("The endpoint isn't on the expected cluster.", why)
                    })?;
                self.network = Some(network.clone());
                network
            }
        };
        let adapter = SolanaAdapter::new(transport, network);
        Ok(match &self.config.cache {
            None => adapter,
            Some(dir) => adapter.with_cache(
                ReceiptCache::open(dir)
                    .map_err(|_| ToolError::Failed("The receipt cache can't be opened.".into()))?,
                CachePolicy::Use,
            ),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::run_id;

    #[test]
    fn a_run_id_says_when_it_began_and_differs_by_process() {
        let id = run_id("2026-12-27T12:04:11.120Z", 7);
        assert!(id.starts_with("run-20261227T120411120-"), "{id}");
        assert_ne!(id, run_id("2026-12-27T12:04:11.120Z", 8));
    }
}
