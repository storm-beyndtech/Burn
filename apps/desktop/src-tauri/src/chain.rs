//! Reads a wallet or a transaction into a case folder with the code of `burn fetch` (ADR-058). The
//! RPC URL often holds a paid key: it stays here, and the page is told only whose endpoint it is.

use std::io;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};

use burn_chain_solana::{SolanaAdapter, Transport};
use burn_cli::http::HttpTransport;
use burn_cli::{
    CLUSTERS, FetchError, Outcome, Step, TargetArgs, base58_len, case_init, default_cache_dir,
    fetch_told, genesis_hash,
};
use burn_core::cache::{CachePolicy, ReceiptCache};
use burn_core::case::CaseFolder;
use serde::{Deserialize, Serialize};

use crate::vault::Vault;

const MOST: u32 = 1000;

/// What the page is told of an endpoint.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct About {
    provider: String,
    network: String,
    /// It is there at the next start too.
    kept: bool,
}

/// What the page asks first: the endpoint, if there is one, and whether one would be kept.
#[derive(Debug, PartialEq, Serialize)]
pub struct Known {
    pub endpoint: Option<About>,
    pub keeps: bool,
}

struct Endpoint {
    url: String,
    about: About,
    /// Asked in this run which network it serves. One from an earlier run may have changed since.
    checked: bool,
}

/// What the app holds of the chain while it is open.
pub struct Chain {
    vault: Vault,
    endpoint: Mutex<Option<Endpoint>>,
    reading: AtomicBool,
    stop: AtomicBool,
    /// A case just read, until the page asks to open it.
    pub made: Mutex<Option<PathBuf>>,
}

/// What to read, as the page asks for it.
#[derive(Deserialize)]
pub struct Ask {
    pub target: String,
    pub limit: u32,
    /// What to call the new case. None reads into the case that is open.
    pub name: Option<String>,
}

/// How far a read is.
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct Progress {
    read: usize,
    /// How many there are to read, once that is known.
    of: Option<usize>,
    transfers: usize,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Done {
    #[serde(flatten)]
    progress: Progress,
    gaps: Vec<String>,
    stopped: bool,
}

fn held<T>(lock: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    lock.lock().unwrap_or_else(|broken| broken.into_inner())
}

/// Runs a read to its end on a thread of its own: it isn't one the app's own work can wait for.
fn finish<T: Send>(work: impl AsyncFnOnce() -> T + Send) -> Result<T, String> {
    std::thread::scope(|scope| {
        scope
            .spawn(|| tauri::async_runtime::block_on(work()))
            .join()
            .map_err(|_| "Reading broke off.".to_string())
    })
}

impl Chain {
    pub fn new(vault: Vault) -> Self {
        Self {
            vault,
            endpoint: Mutex::default(),
            reading: AtomicBool::default(),
            stop: AtomicBool::default(),
            made: Mutex::default(),
        }
    }

    /// The endpoint in use, or the one kept by an earlier run. Asks nothing of the network.
    pub fn endpoint(&self) -> Known {
        let mut endpoint = held(&self.endpoint);
        if endpoint.is_none() {
            *endpoint = self.vault.read().as_deref().and_then(remembered);
        }
        Known {
            endpoint: endpoint.as_ref().map(|each| each.about.clone()),
            keeps: Vault::KEEPS,
        }
    }

    pub fn forget_endpoint(&self) -> Result<(), String> {
        *held(&self.endpoint) = None;
        if self.vault.forget() {
            Ok(())
        } else {
            Err("Windows wouldn't remove it from its password store.".into())
        }
    }

    /// Takes the user's endpoint once it answers as a public Solana network.
    pub fn use_endpoint(&self, url: &str) -> Result<About, String> {
        let url = url.trim();
        let transport = HttpTransport::new(url).map_err(sentence)?;
        let genesis = finish(async || genesis_hash(&transport).await)?.map_err(sentence)?;
        let network = network(&genesis)?;
        let about = About {
            provider: provider(url),
            network: network.into(),
            kept: self.vault.keep(&format!("{network} {url}")),
        };
        *held(&self.endpoint) = Some(Endpoint {
            url: url.into(),
            about: about.clone(),
            checked: true,
        });
        Ok(about)
    }

    pub fn stop(&self) {
        self.stop.store(true, Ordering::Relaxed);
    }

    /// Reads into `folder`, saying how far it is. One read at a time.
    pub fn read(
        &self,
        ask: &Ask,
        folder: &Path,
        mut say: impl FnMut(Progress) + Send,
    ) -> Result<Done, String> {
        let target = target(ask)?;
        let (transport, network, checked) = {
            let endpoint = held(&self.endpoint);
            let endpoint = endpoint.as_ref().ok_or("There is no RPC URL yet.")?;
            let transport = HttpTransport::new(&endpoint.url).map_err(sentence)?;
            let network = endpoint.about.network.clone();
            (transport, network, endpoint.checked)
        };
        if self.reading.swap(true, Ordering::AcqRel) {
            return Err("Another wallet is still being read.".into());
        }
        let _reading = Reading(&self.reading);
        self.stop.store(false, Ordering::Relaxed);
        finish(async || {
            if !checked {
                let genesis = genesis_hash(&transport).await.map_err(sentence)?;
                if self::network(&genesis)? != network {
                    return Err("This RPC URL now serves another network. Change it first.".into());
                }
                if let Some(endpoint) = held(&self.endpoint).as_mut() {
                    endpoint.checked = true;
                }
            }
            let mut adapter = SolanaAdapter::new(transport, network);
            if let Some(dir) = default_cache_dir() {
                let cache = ReceiptCache::open(dir).map_err(|error| error.to_string())?;
                adapter = adapter.with_cache(cache, CachePolicy::Use);
            }
            read(&adapter, folder, &target, |progress| {
                say(progress);
                !self.stop.load(Ordering::Relaxed)
            })
            .await
        })?
    }
}

/// Says the read is over however it ends.
struct Reading<'a>(&'a AtomicBool);

impl Drop for Reading<'_> {
    fn drop(&mut self) {
        self.0.store(false, Ordering::Release);
    }
}

/// Reads until it is done or `go_on` says no. What was read is in the folder either way.
async fn read<T: Transport>(
    adapter: &SolanaAdapter<T>,
    folder: &Path,
    target: &TargetArgs,
    mut go_on: impl FnMut(Progress) -> bool,
) -> Result<Done, String> {
    let one = base58_len(&target.target) == Some(64);
    let mut progress = Progress {
        of: one.then_some(1),
        ..Progress::default()
    };
    let (mut gaps, mut kept) = (Vec::new(), 0);
    let result = fetch_told(
        adapter,
        &CaseFolder::new(folder),
        target,
        "finalized",
        &mut |step| {
            match step {
                Step::Receipt { .. } => {
                    kept += 1;
                    return Ok(());
                }
                Step::Account(_) => {}
                Step::History(count) => progress.of = Some(count),
                Step::Transaction { outcome, .. } => {
                    progress.read += 1;
                    if let Outcome::Read { transfers, .. } = outcome {
                        progress.transfers += transfers;
                    }
                }
                Step::Gap(why) => gaps.push(why.to_string()),
            }
            if go_on(progress.clone()) {
                Ok(())
            } else {
                Err(FetchError::Stopped)
            }
        },
    )
    .await;
    let stopped = match result {
        Ok(_) => false,
        Err(FetchError::Stopped) => true,
        Err(error) => return Err(sentence(error.to_string())),
    };
    if kept == 0 {
        return Err(match gaps.first() {
            Some(why) => format!("Nothing could be read. {}", sentence(why.clone())),
            None => "Nothing was read.".into(),
        });
    }
    // Git is told to leave the evidence's bytes alone. What the folder already has stays.
    case_init(folder, &mut io::sink()).map_err(|error| sentence(error.to_string()))?;
    Ok(Done {
        progress,
        gaps,
        stopped,
    })
}

fn target(ask: &Ask) -> Result<TargetArgs, String> {
    let target = ask.target.trim();
    if !matches!(base58_len(target), Some(32 | 64)) {
        return Err("That isn't a Solana wallet or transaction.".into());
    }
    Ok(TargetArgs {
        target: target.into(),
        limit: ask.limit.clamp(1, MOST),
        before: None,
        no_cache: false,
    })
}

/// What `use_endpoint` kept: the network, then the URL.
fn remembered(kept: &str) -> Option<Endpoint> {
    let (network, url) = kept.split_once(' ')?;
    CLUSTERS.iter().find(|(_, name)| *name == network)?;
    HttpTransport::new(url).ok()?;
    Some(Endpoint {
        url: url.into(),
        about: About {
            provider: provider(url),
            network: network.into(),
            kept: true,
        },
        checked: false,
    })
}

fn network(genesis: &str) -> Result<&'static str, String> {
    CLUSTERS
        .iter()
        .find(|(hash, _)| *hash == genesis)
        .map(|(_, name)| *name)
        .ok_or_else(|| "This endpoint isn't one of Solana's public networks.".into())
}

/// Whose endpoint it is: the end of its host. What stands before that can name an account.
fn provider(url: &str) -> String {
    let host = url.split_once("://").map_or(url, |(_, rest)| rest);
    let host = host.split(['/', '?', '#']).next().unwrap_or_default();
    let host = host.rsplit('@').next().unwrap_or_default();
    let named = host.split(':').next().unwrap_or_default();
    let labels: Vec<_> = named.split('.').collect();
    let is_number = labels.iter().all(|label| label.parse::<u8>().is_ok());
    if host.starts_with('[') || is_number || labels.len() < 2 {
        return "this network".into();
    }
    labels[labels.len() - 2..].join(".").to_lowercase()
}

/// Where a new case goes: a folder of this name in `cases`. Never one that is there already.
pub fn place(cases: &Path, name: &str) -> Result<PathBuf, String> {
    let name = name.trim();
    let stem = name.split('.').next().unwrap_or_default().trim_end();
    let reserved = ["CON", "PRN", "AUX", "NUL"]
        .iter()
        .any(|each| stem.eq_ignore_ascii_case(each))
        || (stem.chars().count() == 4
            && ["COM", "LPT"].iter().any(|each| {
                stem.get(..3)
                    .is_some_and(|start| start.eq_ignore_ascii_case(each))
            }));
    let odd = |c: char| c.is_control() || r#"<>:"/\|?*"#.contains(c);
    if name.is_empty() {
        return Err("The case needs a name.".into());
    }
    if reserved || name.starts_with('.') || name.ends_with('.') || name.contains(odd) {
        return Err("A folder can't have that name.".into());
    }
    if name.chars().count() > 80 {
        return Err("That name is too long.".into());
    }
    let folder = cases.join(name);
    if folder.symlink_metadata().is_ok() {
        return Err(format!("There is already a case called {name}."));
    }
    Ok(folder)
}

/// The command line's messages start small and have no full stop.
fn sentence(text: impl Into<String>) -> String {
    let text = text.into();
    let mut rest = text.chars();
    let first = rest.next().map(|c| c.to_uppercase().to_string());
    let stop = if text.ends_with('.') { "" } else { "." };
    format!("{}{}{stop}", first.unwrap_or_default(), rest.as_str())
}

#[cfg(test)]
mod tests {
    use super::*;
    use burn_chain_solana::Recorded;
    use std::fs;
    use std::io::{Read, Write};
    use std::net::TcpListener;

    const SOL_TRANSFER: &str =
        "5Hfwije2fm1TtUPM3YJ2nokwYEXJFeSz1AjNAB2QSsxt9McjpcAUuCNQ8fPbGJHjxWiDnh7Kn6H3GUjsa9rbH9cv";
    const PING: &str = "ping6gwBZx1ccMMFyLgkVSupUmujYrFidEXuNRPq989";

    fn ask(target: &str) -> Ask {
        Ask {
            target: target.into(),
            limit: 3,
            name: None,
        }
    }

    /// What one run of the app holds, with a store no other test shares.
    fn run(name: &str) -> Chain {
        Chain::new(Vault::new(format!(
            "burn-test-chain-{}-{name}",
            std::process::id()
        )))
    }

    fn scratch(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("burn-chain-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        dir
    }

    /// The command line's own recordings of mainnet.
    fn recorded() -> SolanaAdapter<Recorded> {
        let crates = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../crates");
        let mut all =
            Recorded::from_dir(crates.join("burn-chain-solana/tests/recordings")).unwrap();
        for each in fs::read_dir(crates.join("burn-cli/tests/recordings")).unwrap() {
            let path = each.unwrap().path();
            let name = path.file_name().unwrap().to_str().unwrap().to_string();
            if let Some(stem) = name.strip_suffix(".request.json") {
                let answer = path.with_file_name(format!("{stem}.response.json"));
                all = all
                    .with(&fs::read(&path).unwrap(), &fs::read(answer).unwrap())
                    .unwrap();
            }
        }
        SolanaAdapter::new(all, "mainnet-beta")
    }

    /// An endpoint on this machine that gives every request the same answer.
    fn endpoint(status: &str, body: &str) -> String {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let at = listener.local_addr().unwrap();
        let answer = format!(
            "HTTP/1.1 {status}\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{body}",
            body.len()
        );
        std::thread::spawn(move || {
            for stream in listener.incoming() {
                let mut stream = stream.unwrap();
                let _ = stream.read(&mut [0; 4096]);
                let _ = stream.write_all(answer.as_bytes());
            }
        });
        format!("http://{at}/?api-key=SECRET")
    }

    fn genesis(hash: &str) -> String {
        format!(r#"{{"jsonrpc":"2.0","id":1,"result":"{hash}"}}"#)
    }

    #[test]
    fn a_wallet_becomes_a_case() {
        let case = scratch("wallet");
        let mut said = Vec::new();
        let done = finish(async || {
            read(&recorded(), &case, &target(&ask(PING)).unwrap(), |now| {
                said.push(now);
                true
            })
            .await
        })
        .unwrap()
        .unwrap();
        assert!(!done.stopped);
        assert_eq!(done.progress.of, said.last().unwrap().of);
        assert!(case.join("receipts").is_dir() && case.join("transfers").is_dir());
        let attributes = fs::read_to_string(case.join(".gitattributes")).unwrap();
        assert!(attributes.contains("receipts/** -text"));
        fs::remove_dir_all(case).unwrap();
    }

    #[test]
    fn stopping_keeps_what_was_read() {
        let case = scratch("stopped");
        let done = finish(async || {
            let target = target(&ask(SOL_TRANSFER)).unwrap();
            read(&recorded(), &case, &target, |_| false).await
        })
        .unwrap()
        .unwrap();
        assert!(done.stopped);
        assert_eq!((done.progress.read, done.progress.of), (1, Some(1)));
        assert!(case.join(format!("transfers/{SOL_TRANSFER}.csv")).exists());
        fs::remove_dir_all(case).unwrap();
    }

    #[test]
    fn an_endpoint_that_answers_nothing_leaves_no_folder() {
        let chain = run("nothing");
        *held(&chain.endpoint) = Some(Endpoint {
            url: endpoint("500 Internal Server Error", ""),
            about: About {
                provider: "this network".into(),
                network: "devnet".into(),
                kept: false,
            },
            checked: true,
        });
        let case = scratch("nothing");
        let why = chain.read(&ask(PING), &case, |_| {}).unwrap_err();
        assert!(why.starts_with("Nothing could be read.") && !why.contains("SECRET"));
        assert!(!case.exists());
        // It is over, so the next may start.
        assert!(!chain.reading.load(Ordering::Relaxed));
    }

    #[test]
    fn an_endpoint_is_taken_once_it_answers_as_solana() {
        let chain = run("taken");
        assert!(chain.read(&ask(PING), &scratch("none"), |_| {}).is_err());
        let (mainnet, name) = CLUSTERS[0];
        let about = chain
            .use_endpoint(&format!(" {} ", endpoint("200 OK", &genesis(mainnet))))
            .unwrap();
        assert_eq!(about.network, name);
        assert_eq!(chain.endpoint().endpoint, Some(about));
        for wrong in [
            endpoint("200 OK", &genesis("another")),
            endpoint(
                "200 OK",
                r#"{"jsonrpc":"2.0","id":1,"error":{"code":-32601}}"#,
            ),
            endpoint("401 Unauthorized", ""),
            "SECRET".into(),
            "file:///SECRET".into(),
        ] {
            let why = chain.use_endpoint(&wrong).unwrap_err();
            assert!(
                !why.contains("SECRET") && !why.contains("127.0.0.1"),
                "{why}"
            );
        }
        // The one that works stays.
        assert!(chain.endpoint().endpoint.is_some());
        chain.forget_endpoint().unwrap();
    }

    #[test]
    #[cfg(windows)]
    fn an_endpoint_is_there_at_the_next_start_until_it_is_forgotten() {
        let (mainnet, _) = CLUSTERS[0];
        let taken = run("next")
            .use_endpoint(&endpoint("200 OK", &genesis(mainnet)))
            .unwrap();
        assert!(taken.kept);
        let next = run("next");
        assert_eq!(next.endpoint().endpoint, Some(taken));
        next.forget_endpoint().unwrap();
        assert_eq!(next.endpoint().endpoint, None);
        assert_eq!(run("next").endpoint().endpoint, None);
    }

    #[test]
    fn a_remembered_endpoint_that_serves_another_network_reads_nothing() {
        let chain = run("moved");
        let (devnet, _) = CLUSTERS[1];
        let url = endpoint("200 OK", &genesis(devnet));
        *held(&chain.endpoint) = remembered(&format!("mainnet-beta {url}"));
        let case = scratch("moved");
        let why = chain.read(&ask(PING), &case, |_| {}).unwrap_err();
        assert!(why.contains("another network") && !case.exists(), "{why}");
        for odd in [
            "",
            "mainnet-beta",
            "elsewhere https://a.b",
            "devnet file:///x",
        ] {
            assert!(remembered(odd).is_none(), "{odd:?}");
        }
    }

    #[test]
    fn a_provider_is_named_without_the_account() {
        for (url, name) in [
            (
                "https://mainnet.helius-rpc.com/?api-key=SECRET",
                "helius-rpc.com",
            ),
            (
                "https://my-team-1a2b.solana-mainnet.quiknode.pro/SECRET/",
                "quiknode.pro",
            ),
            ("https://user:SECRET@rpc.Example.com:8899/x", "example.com"),
            ("http://127.0.0.1:8899", "this network"),
            ("http://localhost:8899", "this network"),
            ("http://[::1]:8899", "this network"),
        ] {
            assert_eq!(provider(url), name);
        }
    }

    #[test]
    fn a_new_case_takes_a_name_and_never_a_path() {
        let cases = scratch("names");
        fs::create_dir_all(cases.join("Taken")).unwrap();
        assert_eq!(
            place(&cases, " The first one ").unwrap(),
            cases.join("The first one")
        );
        for wrong in [
            "",
            "  ",
            ".",
            "..",
            ".git",
            "a/b",
            "a\\b",
            "C:x",
            "a?",
            "ends.",
            "nul",
            "NUL.txt",
            "com1",
            "a\nb",
            "Taken",
            &"x".repeat(81),
        ] {
            assert!(place(&cases, wrong).is_err(), "{wrong:?}");
        }
        assert!(place(&cases, "Case Ünïcode 漢字").is_ok());
        assert!(place(&cases, "common").is_ok());
        fs::remove_dir_all(cases).unwrap();
    }

    #[test]
    fn only_a_wallet_or_a_transaction_is_read() {
        assert!(target(&ask(" ping6gwBZx1ccMMFyLgkVSupUmujYrFidEXuNRPq989\n")).is_ok());
        for wrong in ["", "0xabc", "hello", "../x"] {
            assert!(target(&ask(wrong)).is_err());
        }
        let mut many = ask(PING);
        many.limit = 1_000_000;
        assert_eq!(target(&many).unwrap().limit, MOST);
    }
}
