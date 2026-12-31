//! The `burn` binary's commands (ADR-025). The binary itself (`main.rs`) only parses arguments,
//! builds the HTTP transport and runs these; everything here takes any [`Transport`], so tests
//! run on recorded responses.

pub mod args;
pub mod http;
pub mod verify;
pub mod window;

use std::collections::BTreeMap;
use std::fs;
use std::io::{self, Write};
use std::path::{Path, PathBuf};

use burn_chain_solana::{SolanaAdapter, Transport};
use burn_core::cache::{CachePolicy, ReceiptCache};
use burn_core::case::{CaseError, CaseFolder, Written};
use burn_core::chain::{AdapterError, Address, ChainAdapter, Page, TxId};
use burn_core::receipt::{Json, Receipt, parse};

pub use args::{Command, FetchArgs, TargetArgs, Topic, VerifyArgs, What, WindowArgs};
pub use verify::verify_command;
pub use window::fetch_window;

/// The exit codes (ADR-025 amendment 4).
pub mod exit {
    pub const OK: i32 = 0;
    pub const FAILED: i32 = 1;
    pub const MISMATCH: i32 = 2;
    pub const INCOMPLETE: i32 = 3;
}

/// The public clusters, by genesis hash.
pub const CLUSTERS: [(&str, &str); 3] = [
    (
        "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d",
        "mainnet-beta",
    ),
    ("EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG", "devnet"),
    ("4uhcVJyU9pJkvQyS88uRDiswHXSCkY3zQawwpjk2NsNY", "testnet"),
];

/// The number of bytes a base58 string decodes to, or `None` if it isn't base58.
pub fn base58_len(text: &str) -> Option<usize> {
    const ALPHABET: &[u8] = b"123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
    let zeros = text.bytes().take_while(|&b| b == b'1').count();
    let mut bytes: Vec<u8> = Vec::new();
    for c in text.bytes().skip(zeros) {
        let mut carry = ALPHABET.iter().position(|&a| a == c)? as u32;
        for byte in bytes.iter_mut() {
            carry += u32::from(*byte) * 58;
            *byte = (carry & 0xff) as u8;
            carry >>= 8;
        }
        while carry > 0 {
            bytes.push((carry & 0xff) as u8);
            carry >>= 8;
        }
    }
    (!text.is_empty()).then_some(zeros + bytes.len())
}

/// The cache folder: `BURN_CACHE`, or the platform's cache folder under `burn/`.
pub fn default_cache_dir() -> Option<PathBuf> {
    let var = |name: &str| {
        std::env::var_os(name)
            .filter(|v| !v.is_empty())
            .map(PathBuf::from)
    };
    if let Some(dir) = var("BURN_CACHE") {
        return Some(dir);
    }
    let base = if cfg!(windows) {
        var("LOCALAPPDATA")
    } else if cfg!(target_os = "macos") {
        var("HOME").map(|h| h.join("Library/Caches"))
    } else {
        var("XDG_CACHE_HOME").or_else(|| var("HOME").map(|h| h.join(".cache")))
    };
    base.map(|b| b.join("burn").join("cache"))
}

/// Asks the endpoint for its genesis hash, which names the cluster.
pub async fn genesis_hash<T: Transport>(transport: &T) -> Result<String, String> {
    let raw = transport
        .post(br#"{"id":1,"jsonrpc":"2.0","method":"getGenesisHash","params":[]}"#)
        .await?;
    match parse(&raw) {
        Ok(Json::Object(mut fields)) => match fields.remove("result") {
            Some(Json::String(hash)) => Ok(hash),
            _ => Err("the endpoint didn't return a genesis hash".into()),
        },
        _ => Err("the endpoint's answer isn't JSON-RPC".into()),
    }
}

/// The network to label receipts with: the one asked for, checked against the endpoint.
pub fn resolve_network(asked: Option<&str>, genesis: &str) -> Result<String, String> {
    let known = CLUSTERS
        .iter()
        .find(|(hash, _)| *hash == genesis)
        .map(|(_, name)| *name);
    match (asked, known) {
        (Some(asked), Some(known)) if asked != known => Err(format!(
            "the endpoint serves {known}, not {asked}: receipts would be labelled wrongly"
        )),
        (Some(asked), None) if CLUSTERS.iter().any(|(_, name)| *name == asked) => {
            Err(format!("the endpoint isn't {asked} (genesis {genesis})"))
        }
        (Some(asked), _) => Ok(asked.to_string()),
        (None, Some(known)) => Ok(known.to_string()),
        (None, None) => Err(format!(
            "the endpoint's cluster (genesis {genesis}) isn't a public one: name it with --network"
        )),
    }
}

/// What a fetch did.
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub struct Summary {
    pub receipts_new: usize,
    pub receipts_kept: usize,
    pub tables_new: usize,
    /// Reads that couldn't complete: a gap, never a pass.
    pub incomplete: Vec<String>,
}

impl Summary {
    pub fn exit_code(&self) -> i32 {
        if self.incomplete.is_empty() {
            exit::OK
        } else {
            exit::INCOMPLETE
        }
    }
}

/// Why a fetch stopped.
#[derive(Debug)]
pub enum FetchError {
    Case(CaseError),
    Io(io::Error),
    /// A response that isn't what the method promises, or a request the chain can't answer.
    Read(AdapterError),
    Usage(String),
    /// Whoever was told of a step asked to go no further. What was read stays in the case.
    Stopped,
}

impl std::fmt::Display for FetchError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            FetchError::Case(e) => write!(f, "writing the case folder: {e}"),
            FetchError::Io(e) => write!(f, "{e}"),
            FetchError::Read(e) => write!(f, "{e}"),
            FetchError::Usage(why) => write!(f, "{why}"),
            FetchError::Stopped => write!(f, "stopped"),
        }
    }
}

impl From<CaseError> for FetchError {
    fn from(e: CaseError) -> Self {
        FetchError::Case(e)
    }
}

impl From<io::Error> for FetchError {
    fn from(e: io::Error) -> Self {
        FetchError::Io(e)
    }
}

/// One thing a fetch did, told as it happens. Printed, it is the line `burn fetch` shows.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Step<'a> {
    Receipt {
        new: bool,
        path: &'a str,
        method: &'a str,
    },
    /// The account's lamports, or none when the chain has no such account.
    Account(Option<String>),
    /// How many transactions are about to be read.
    History(usize),
    Transaction {
        signature: &'a str,
        outcome: Outcome<'a>,
    },
    /// A read that couldn't complete.
    Gap(&'a str),
}

/// What a transaction turned out to be.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Outcome<'a> {
    /// The chain has no record of it.
    Unknown,
    Read {
        succeeded: bool,
        transfers: usize,
        /// Its table, and whether this fetch wrote it. None when it moved nothing.
        table: Option<(&'a str, bool)>,
    },
}

impl std::fmt::Display for Step<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Step::Receipt { new, path, method } => {
                write!(
                    f,
                    "  {} {path}  {method}",
                    if *new { "new " } else { "kept" }
                )
            }
            Step::Account(Some(lamports)) => write!(f, "  account: {lamports} lamports"),
            Step::Account(None) => write!(f, "  account: none on chain"),
            Step::History(count) => write!(f, "  history: {count} transactions"),
            Step::Transaction { signature, outcome } => {
                write!(f, "  {signature}: ")?;
                let Outcome::Read {
                    succeeded,
                    transfers,
                    table,
                } = outcome
                else {
                    return write!(f, "the chain has no record of it");
                };
                let what = if *succeeded {
                    "succeeded"
                } else {
                    "failed, moved nothing"
                };
                match table {
                    Some((path, true)) => write!(f, "{what}, {transfers} transfers in {path}"),
                    Some((path, false)) => write!(f, "{what}, {path} already there"),
                    None => write!(f, "{what}, no transfers"),
                }
            }
            Step::Gap(why) => write!(f, "  gap  {why}"),
        }
    }
}

/// Hears of each step. An error from it ends the fetch there.
pub type Tell<'a> = &'a mut dyn FnMut(Step<'_>) -> Result<(), FetchError>;

/// `burn fetch`, after the arguments are parsed: checks the cluster, then reads and writes.
pub async fn fetch_command<T: Transport>(
    transport: T,
    args: &FetchArgs,
    cache: Option<PathBuf>,
    out: &mut dyn Write,
) -> Result<Summary, FetchError> {
    let genesis = genesis_hash(&transport)
        .await
        .map_err(|e| FetchError::Read(AdapterError::Transport(e)))?;
    let network = resolve_network(args.network.as_deref(), &genesis).map_err(FetchError::Usage)?;
    let mut adapter = SolanaAdapter::new(transport, network.clone());
    writeln!(
        out,
        "Reading Solana {network} at {} finality.",
        args.finality
    )?;
    let folder = CaseFolder::new(&args.case);
    match &args.what {
        What::Target(target) => {
            if let Some(dir) = cache.filter(|_| !target.no_cache) {
                adapter = adapter.with_cache(ReceiptCache::open(dir)?, CachePolicy::Use);
            }
            fetch(&adapter, &folder, target, &args.finality, out).await
        }
        // A window's answers would fill the cache, and its folder already says what's been read.
        What::Window(window) => fetch_window(&adapter, &folder, window, &args.finality, out).await,
    }
}

/// Reads a signature or an address, writes everything into `folder` and prints each step.
pub async fn fetch<T: Transport>(
    adapter: &SolanaAdapter<T>,
    folder: &CaseFolder,
    args: &TargetArgs,
    finality: &str,
    out: &mut dyn Write,
) -> Result<Summary, FetchError> {
    let summary = fetch_told(adapter, folder, args, finality, &mut |step| {
        Ok(writeln!(out, "{step}")?)
    })
    .await?;
    writeln!(
        out,
        "{} new receipts, {} already in the case, {} new transfer tables.",
        summary.receipts_new, summary.receipts_kept, summary.tables_new
    )?;
    if !summary.incomplete.is_empty() {
        writeln!(out, "{} reads couldn't complete:", summary.incomplete.len())?;
        for line in &summary.incomplete {
            writeln!(out, "  {line}")?;
        }
    }
    Ok(summary)
}

/// The same, telling each step to `tell`: for a caller that shows it some other way.
pub async fn fetch_told<T: Transport>(
    adapter: &SolanaAdapter<T>,
    folder: &CaseFolder,
    args: &TargetArgs,
    finality: &str,
    tell: Tell<'_>,
) -> Result<Summary, FetchError> {
    let mut summary = Summary::default();
    match base58_len(&args.target) {
        Some(64) => {
            transaction(adapter, folder, &args.target, finality, &mut summary, tell).await?;
        }
        Some(32) => {
            let address = Address(args.target.clone());
            match adapter.account(&address, finality).await {
                Ok(read) => {
                    let (account, receipts) = read.into_parts();
                    write_receipts(folder, &receipts, &mut summary, tell)?;
                    let lamports = account.balance.map(|held| held.base_units().to_string());
                    tell(Step::Account(lamports))?;
                }
                Err(e) => gap(&mut summary, format!("account {}", address.0), e, tell)?,
            }
            let page = Page {
                limit: args.limit,
                before: args.before.clone().map(TxId),
            };
            let ids = match adapter.transactions_for(&address, &page, finality).await {
                Ok(read) => {
                    let (ids, receipts) = read.into_parts();
                    write_receipts(folder, &receipts, &mut summary, tell)?;
                    tell(Step::History(ids.len()))?;
                    ids
                }
                Err(e) => {
                    gap(&mut summary, format!("history of {}", address.0), e, tell)?;
                    Vec::new()
                }
            };
            for id in ids {
                transaction(adapter, folder, &id.0, finality, &mut summary, tell).await?;
            }
        }
        _ => {
            return Err(FetchError::Usage(format!(
                "`{}` is neither a Solana signature (64 bytes) nor an address (32 bytes)",
                args.target
            )));
        }
    }
    Ok(summary)
}

async fn transaction<T: Transport>(
    adapter: &SolanaAdapter<T>,
    folder: &CaseFolder,
    signature: &str,
    finality: &str,
    summary: &mut Summary,
    tell: Tell<'_>,
) -> Result<(), FetchError> {
    let read = match adapter.transaction(&TxId(signature.into()), finality).await {
        Ok(read) => read,
        Err(e) => return gap(summary, format!("transaction {signature}"), e, tell),
    };
    let (tx, receipts) = read.into_parts();
    write_receipts(folder, &receipts, summary, tell)?;
    let Some(tx) = tx else {
        let outcome = Outcome::Unknown;
        return tell(Step::Transaction { signature, outcome });
    };
    let written = folder.write_transfers(&tx, &receipts[0])?;
    let table = match &written {
        Written::New(path) => {
            summary.tables_new += 1;
            Some((path.as_str(), true))
        }
        Written::Kept(path) => Some((path.as_str(), false)),
        Written::Nothing => None,
    };
    let outcome = Outcome::Read {
        succeeded: tx.succeeded,
        transfers: tx.transfers.len(),
        table,
    };
    tell(Step::Transaction { signature, outcome })
}

fn write_receipts(
    folder: &CaseFolder,
    receipts: &[Receipt],
    summary: &mut Summary,
    tell: Tell<'_>,
) -> Result<(), FetchError> {
    for receipt in receipts {
        let written = folder.write_receipt(receipt)?;
        let (new, path) = match &written {
            Written::New(path) => (true, path),
            Written::Kept(path) => (false, path),
            Written::Nothing => continue,
        };
        if new {
            summary.receipts_new += 1;
        } else {
            summary.receipts_kept += 1;
        }
        tell(Step::Receipt {
            new,
            path,
            method: &receipt.method,
        })?;
    }
    Ok(())
}

/// A read that couldn't complete is recorded as a gap and the fetch goes on. A response that
/// breaks its method's promise stops the run.
fn gap(
    summary: &mut Summary,
    what: String,
    error: AdapterError,
    tell: Tell<'_>,
) -> Result<(), FetchError> {
    match error {
        AdapterError::Unavailable(_) | AdapterError::Transport(_) => {
            let line = format!("{what}: {error}");
            tell(Step::Gap(&line))?;
            summary.incomplete.push(line);
            Ok(())
        }
        other => Err(FetchError::Read(other)),
    }
}

/// Evidence is checked byte for byte, and Git for Windows rewrites line endings on checkout.
const CASE_ATTRIBUTES: &str = "\
# Evidence is checked byte for byte: git must not change its line endings.
receipts/** -text
transfers/** -text
windows/** -text
";

/// `burn case init`: makes the folder and its `receipts/` and `transfers/`, and tells git to leave
/// the bytes in them alone. A `.gitattributes` that is there stays as it is.
pub fn case_init(dir: &Path, out: &mut dyn Write) -> Result<(), FetchError> {
    for sub in ["receipts", "transfers"] {
        fs::create_dir_all(dir.join(sub))?;
    }
    let attributes = dir.join(".gitattributes");
    if !attributes.exists() {
        fs::write(attributes, CASE_ATTRIBUTES)?;
    }
    writeln!(out, "Case folder ready at {}.", dir.display())?;
    Ok(())
}

/// `burn case show`: what the folder holds, with every receipt checked. Returns the exit code.
pub fn case_show(dir: &Path, out: &mut dyn Write) -> Result<i32, FetchError> {
    if !dir.is_dir() {
        return Err(FetchError::Usage(format!(
            "{} isn't a folder",
            dir.display()
        )));
    }
    let folder = CaseFolder::new(dir);
    let mut by_method: BTreeMap<String, usize> = BTreeMap::new();
    let mut problems = Vec::new();
    let digests = folder.receipt_digests()?;
    for digest in &digests {
        match folder.read_receipt(digest) {
            Ok(receipt) => *by_method.entry(receipt.method).or_default() += 1,
            Err(e) => problems.push(e.to_string()),
        }
    }
    let (mut tables, mut rows) = (0, 0);
    if let Ok(entries) = fs::read_dir(dir.join("transfers")) {
        for entry in entries {
            let path = entry?.path();
            if path.extension().is_some_and(|e| e == "csv") {
                tables += 1;
                rows += fs::read_to_string(&path)?.lines().count().saturating_sub(1);
            }
        }
    }
    writeln!(out, "{}", dir.display())?;
    writeln!(
        out,
        "  receipts: {} ({} check out)",
        digests.len(),
        digests.len() - problems.len()
    )?;
    for (method, count) in &by_method {
        writeln!(out, "    {method}: {count}")?;
    }
    writeln!(out, "  transfer tables: {tables}, {rows} transfers")?;
    for (window, record) in folder.windows()? {
        writeln!(
            out,
            "  {}: {} blocks read, {} slots proved empty, {} not read, {} transfers",
            window.path(),
            record.settled.read,
            record.settled.skipped,
            record.not_read(),
            record.transfers
        )?;
        for slot in window.block_numbers()? {
            if let Err(e) = window.read_block(slot) {
                problems.push(e.to_string());
            }
        }
    }
    if problems.is_empty() {
        return Ok(exit::OK);
    }
    writeln!(out, "  doesn't match its files:")?;
    for problem in &problems {
        writeln!(out, "    {problem}")?;
    }
    Ok(exit::MISMATCH)
}
