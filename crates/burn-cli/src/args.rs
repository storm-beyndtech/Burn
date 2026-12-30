//! Command-line arguments, parsed by hand: the commands are few, and a parser crate would be a
//! dependency to approve for very little.

use std::path::PathBuf;

use burn_core::case::unix_seconds;

/// What the user asked for.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Command {
    Help(Topic),
    Version,
    Fetch(FetchArgs),
    Verify(VerifyArgs),
    CaseInit { dir: PathBuf },
    CaseShow { dir: PathBuf },
}

/// Which help text to print.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Topic {
    Burn,
    Fetch,
    Verify,
    Case,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FetchArgs {
    pub chain: String,
    /// The endpoint. Never printed or written anywhere: it may carry a key.
    pub rpc: String,
    pub case: PathBuf,
    /// The cluster to label receipts with; checked against the endpoint's genesis hash.
    pub network: Option<String>,
    pub finality: String,
    pub what: What,
}

/// What to fetch.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum What {
    /// A signature or an address.
    Target(TargetArgs),
    /// Everything between two moments (ADR-053).
    Window(WindowArgs),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TargetArgs {
    pub target: String,
    pub limit: u32,
    pub before: Option<String>,
    pub no_cache: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WindowArgs {
    pub from: Moment,
    pub to: Moment,
    /// How many blocks one run may read.
    pub max_blocks: u32,
    /// How many are read at once.
    pub parallel: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Moment {
    Slot(u64),
    /// Unix seconds.
    Time(i64),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct VerifyArgs {
    pub case: PathBuf,
    /// The endpoint, unless `--offline`. Never printed or written anywhere.
    pub rpc: Option<String>,
    pub network: Option<String>,
    pub offline: bool,
    pub json: bool,
}

pub const DEFAULT_LIMIT: u32 = 20;
pub const DEFAULT_MAX_BLOCKS: u32 = 1000;
pub const DEFAULT_PARALLEL: u32 = 4;

/// Parses everything after the program name.
pub fn parse(args: &[String]) -> Result<Command, String> {
    let wants_help = args.iter().any(|a| a == "--help" || a == "-h");
    match args.first().map(String::as_str) {
        None | Some("help") => Ok(Command::Help(Topic::Burn)),
        Some("--help" | "-h") => Ok(Command::Help(Topic::Burn)),
        Some("--version" | "-V") => Ok(Command::Version),
        Some("fetch") if wants_help => Ok(Command::Help(Topic::Fetch)),
        Some("verify") if wants_help => Ok(Command::Help(Topic::Verify)),
        Some("case") if wants_help => Ok(Command::Help(Topic::Case)),
        Some("fetch") => fetch(&args[1..]).map(Command::Fetch),
        Some("verify") => verify(&args[1..]).map(Command::Verify),
        Some("case") => case(&args[1..]),
        Some(other) => Err(format!("unknown command `{other}`; see `burn --help`")),
    }
}

fn fetch(args: &[String]) -> Result<FetchArgs, String> {
    let mut chain = None;
    let mut rpc = None;
    let mut case = PathBuf::from(".");
    let mut network = None;
    let mut finality = "finalized".to_string();
    let mut limit = None;
    let mut before = None;
    let mut no_cache = false;
    let mut from = None;
    let mut to = None;
    let mut max_blocks = None;
    let mut parallel = None;
    let mut target = None;
    let mut rest = args.iter();
    while let Some(arg) = rest.next() {
        let mut value = |name: &str| {
            rest.next()
                .cloned()
                .ok_or_else(|| format!("`{name}` needs a value"))
        };
        match arg.as_str() {
            "--chain" => chain = Some(value("--chain")?),
            "--rpc" => rpc = Some(value("--rpc")?),
            "--case" => case = PathBuf::from(value("--case")?),
            "--network" => network = Some(value("--network")?),
            "--finality" => finality = value("--finality")?,
            "--limit" => limit = Some(number("--limit", &value("--limit")?, 1000)?),
            "--before" => before = Some(value("--before")?),
            "--no-cache" => no_cache = true,
            "--from" => from = Some(moment("--from", &value("--from")?)?),
            "--to" => to = Some(moment("--to", &value("--to")?)?),
            "--max-blocks" => {
                max_blocks = Some(number("--max-blocks", &value("--max-blocks")?, 500_000)?);
            }
            "--parallel" => parallel = Some(number("--parallel", &value("--parallel")?, 16)?),
            flag if flag.starts_with('-') => return Err(format!("unknown option `{flag}`")),
            positional => {
                if target.replace(positional.to_string()).is_some() {
                    return Err("give one signature or address".into());
                }
            }
        }
    }
    let chain = chain.ok_or("`--chain` is required (solana)")?;
    if chain != "solana" {
        return Err(format!("`--chain {chain}` isn't supported yet; use solana"));
    }
    if finality != "finalized" && finality != "confirmed" {
        return Err(format!(
            "`--finality` is finalized or confirmed, not `{finality}`"
        ));
    }
    let what = match (target, from, to) {
        (None, Some(from), Some(to)) => {
            if limit.is_some() || before.is_some() || no_cache {
                return Err(
                    "`--limit`, `--before` and `--no-cache` are for an address, not a window"
                        .into(),
                );
            }
            if finality != "finalized" {
                return Err("a window is read at finalized, so it can't change later".into());
            }
            What::Window(WindowArgs {
                from,
                to,
                max_blocks: max_blocks.unwrap_or(DEFAULT_MAX_BLOCKS),
                parallel: parallel.unwrap_or(DEFAULT_PARALLEL),
            })
        }
        (None, None, None) => {
            return Err(
                "give a signature or an address to fetch, or a window with `--from` and `--to`"
                    .into(),
            );
        }
        (Some(target), None, None) => {
            if max_blocks.is_some() || parallel.is_some() {
                return Err("`--max-blocks` and `--parallel` are for a window".into());
            }
            What::Target(TargetArgs {
                target,
                limit: limit.unwrap_or(DEFAULT_LIMIT),
                before,
                no_cache,
            })
        }
        (Some(_), _, _) => {
            return Err(
                "a window holds everyone's transfers: leave out the signature or address".into(),
            );
        }
        (None, _, _) => return Err("a window needs both `--from` and `--to`".into()),
    };
    Ok(FetchArgs {
        chain,
        rpc: rpc.ok_or("`--rpc <url>` is required: your Solana JSON-RPC endpoint")?,
        case,
        network,
        finality,
        what,
    })
}

fn number(name: &str, text: &str, most: u32) -> Result<u32, String> {
    text.parse()
        .ok()
        .filter(|n| (1..=most).contains(n))
        .ok_or_else(|| format!("`{name}` takes 1 to {most}, not `{text}`"))
}

/// A slot number, or a time as `2026-12-30T00:00:00Z` or with its offset.
fn moment(name: &str, text: &str) -> Result<Moment, String> {
    if !text.is_empty() && text.bytes().all(|b| b.is_ascii_digit()) {
        return text
            .parse()
            .map(Moment::Slot)
            .map_err(|_| format!("`{name}` is too large for a slot"));
    }
    unix_seconds(text).map(Moment::Time).ok_or_else(|| {
        format!(
            "`{name}` takes a slot, or a time such as 2026-12-30T00:00:00Z or 2026-12-30T01:00:00+01:00, not `{text}`"
        )
    })
}

fn verify(args: &[String]) -> Result<VerifyArgs, String> {
    let mut rpc = None;
    let mut network = None;
    let mut offline = false;
    let mut json = false;
    let mut case = None;
    let mut rest = args.iter();
    while let Some(arg) = rest.next() {
        let mut value = |name: &str| {
            rest.next()
                .cloned()
                .ok_or_else(|| format!("`{name}` needs a value"))
        };
        match arg.as_str() {
            "--rpc" => rpc = Some(value("--rpc")?),
            "--network" => network = Some(value("--network")?),
            "--offline" => offline = true,
            "--json" => json = true,
            flag if flag.starts_with('-') => return Err(format!("unknown option `{flag}`")),
            positional => {
                if case.replace(PathBuf::from(positional)).is_some() {
                    return Err("give one case folder".into());
                }
            }
        }
    }
    if offline && rpc.is_some() {
        return Err("`--offline` sends nothing, so it takes no `--rpc`".into());
    }
    if !offline && rpc.is_none() {
        return Err(
            "`--rpc <url>` is required to read the chain again; `--offline` checks only the stored bytes"
                .into(),
        );
    }
    Ok(VerifyArgs {
        case: case.ok_or("give the case folder to verify")?,
        rpc,
        network,
        offline,
        json,
    })
}

fn case(args: &[String]) -> Result<Command, String> {
    match (args.first().map(String::as_str), args.get(1), args.len()) {
        (Some("init"), Some(dir), 2) => Ok(Command::CaseInit {
            dir: PathBuf::from(dir),
        }),
        (Some("show"), Some(dir), 2) => Ok(Command::CaseShow {
            dir: PathBuf::from(dir),
        }),
        (None, _, _) => Ok(Command::Help(Topic::Case)),
        _ => Err("use `burn case init <dir>` or `burn case show <dir>`".into()),
    }
}

pub const HELP: &str = "\
burn: chain reads you can verify, written into a case folder.

Usage:
  burn fetch --chain solana --rpc <url> <signature|address> [options]
  burn fetch --chain solana --rpc <url> --from <slot|time> --to <slot|time> [options]
  burn verify <case> --rpc <url> | --offline [--json]
  burn case init <dir>
  burn case show <dir>
  burn --help | --version

Commands:
  fetch   Read a transaction, an address's recent history, or every transfer
          between two moments, and write it into a case folder.
  verify  Read every receipt in a case again and say, for each, whether the
          stored bytes and a new read from the chain still agree with it.
  case    Create a case folder, or show what one holds and check its receipts.

Run `burn <command> --help` for a command's options.

Exit codes:
  0  everything requested was done
  1  the run failed: bad arguments, an unwritable folder, an invalid response
  2  a mismatch: a stored receipt doesn't match its files, or the chain
     now answers differently (burn verify, burn case show)
  3  a requested check or read couldn't complete (unavailable, timed out);
     everything else was still done, and the gap is listed. A mismatch
     outranks it.
";

pub const FETCH_HELP: &str = "\
burn fetch: read the chain into a case folder.

Usage:
  burn fetch --chain solana --rpc <url> <signature|address> [options]
  burn fetch --chain solana --rpc <url> --from <slot|time> --to <slot|time> [options]

A signature fetches that transaction. An address fetches its account and its
most recent transactions, newest first. Each read is written as a receipt in
<case>/receipts/, and each transaction's transfers as <case>/transfers/<signature>.csv.

A window (--from and --to) fetches every transfer anyone made in it, from the
first moment up to but not including the second, into <case>/windows/. Its
window.json says which slots were read, which the chain itself shows were
empty, and which are a gap. Run the same command again to carry on from where
it stopped.

Options:
  --chain solana       The chain. Solana is the only one so far.
  --rpc <url>          Your JSON-RPC endpoint. Burn never prints or stores it.
  --case <dir>         The case folder. Default: the current folder.
  --network <name>     mainnet-beta, devnet or testnet. Default: read from the
                       endpoint's genesis hash. Required for any other cluster.

For a signature or an address:
  --finality <level>   finalized (default) or confirmed.
  --limit <n>          For an address: how many transactions, 1 to 1000. Default: 20.
  --before <signature> For an address: start after this transaction.
  --no-cache           Read everything from the endpoint, not the local cache.

For a window, always read at finalized and never through the cache:
  --from, --to         A slot (483134776) or a time (2026-12-18T20:21:33Z, or
                       with an offset: 2026-12-18T21:21:33+01:00).
  --max-blocks <n>     Stop after reading this many blocks. Default: 1000, four to
                       seven minutes of mainnet and 1 to 3 GB of download. The
                       answers aren't kept.
  --parallel <n>       How many blocks to read at once, 1 to 16. Default: 4.

The local cache is in BURN_CACHE, or the platform's cache folder under burn/.

Exit codes: 0 done, 1 the run failed, 3 a read couldn't complete, or a window
has slots nobody could read.
";

pub const VERIFY_HELP: &str = "\
burn verify: check a case's receipts against their files and the chain.

Usage:
  burn verify <case> --rpc <url> [--network <name>] [--json]
  burn verify <case> --offline [--json]

For every receipt in <case>/receipts/ it answers two questions, side by side:
  stored  Are these the bytes the receipt names?   match, mismatch, missing
  chain   Does a new read agree?                   match, mismatch (with a
                                                   diff), unavailable, or
                                                   not requested (--offline)

Every receipt is read again from the endpoint, never from the local cache;
an identical request is sent once. Unavailable is a gap, never a pass.
A moving read (the chain head, account state, the newest page of an
address's history) answers only for now: if it has changed, it's reported
unavailable with the reason, not as a mismatch. Sources the case cites from
off the chain (evidence.json) are listed as cited, not chain-verifiable.

Every block of a window (<case>/windows/) is read again too, and compared by
its hash, its parent, its time and the transfers in it, so a different
provider can confirm it. Only blocks with something to say are listed, and
the gaps the window states for itself.

Options:
  --rpc <url>        Your JSON-RPC endpoint. Burn never prints or stores it.
  --network <name>   The cluster the endpoint should serve. Default: read from
                     its genesis hash. Receipts from another cluster are
                     reported unavailable.
  --offline          Check only the stored bytes. Nothing is sent.
  --json             Every outcome as JSON, on one line.

Exit codes: 0 every check met, 1 the run failed, 2 a mismatch,
3 a check couldn't complete. A mismatch outranks an incomplete check.
";

pub const CASE_HELP: &str = "\
burn case: create or inspect a case folder.

Usage:
  burn case init <dir>   Create a case folder with receipts/ and transfers/.
  burn case show <dir>   Count what the folder holds, and check every receipt:
                         its file name, digests and response bytes.

Exit codes: 0 done, 1 the run failed, 2 a receipt doesn't match its files.
";
