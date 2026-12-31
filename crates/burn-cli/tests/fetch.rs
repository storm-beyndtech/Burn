//! BW-05-07: `burn fetch` on recorded mainnet responses. No test touches the network.

use std::fs;
use std::path::{Path, PathBuf};
use std::pin::pin;
use std::task::{Context, Poll, Waker};

use burn_chain_solana::{Recorded, SolanaAdapter};
use burn_cli::args::{self, Command, What};
use burn_cli::{
    FetchArgs, FetchError, Step, base58_len, exit, fetch_command, fetch_told, resolve_network,
};
use burn_core::case::CaseFolder;

const SOL_TRANSFER: &str =
    "5Hfwije2fm1TtUPM3YJ2nokwYEXJFeSz1AjNAB2QSsxt9McjpcAUuCNQ8fPbGJHjxWiDnh7Kn6H3GUjsa9rbH9cv";
const FAILED: &str =
    "64fR2kDVBhcvpq7vPx91Abs6hFkNH4dw1wfNjJDnoVPZzg4skovEXgBKWhLtF5L51e2hiiutSZzKvcd4vHAyinWY";
const PING: &str = "ping6gwBZx1ccMMFyLgkVSupUmujYrFidEXuNRPq989";
const MAINNET: &str = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";

fn now<F: Future>(future: F) -> F::Output {
    match pin!(future).poll(&mut Context::from_waker(Waker::noop())) {
        Poll::Ready(output) => output,
        Poll::Pending => panic!("a recorded transport never waits"),
    }
}

/// The adapter's recordings plus this crate's: the address's history and the genesis hash.
fn recorded() -> Recorded {
    let manifest = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    let mut all =
        Recorded::from_dir(manifest.join("../burn-chain-solana/tests/recordings")).unwrap();
    let own = manifest.join("tests/recordings");
    for entry in fs::read_dir(&own).unwrap() {
        let path = entry.unwrap().path();
        let name = path.file_name().unwrap().to_str().unwrap().to_string();
        if let Some(stem) = name.strip_suffix(".request.json") {
            let response = fs::read(own.join(format!("{stem}.response.json"))).unwrap();
            all = all.with(&fs::read(&path).unwrap(), &response).unwrap();
        }
    }
    all
}

fn scratch(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("burn-cli-{}-{name}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    dir
}

fn fetch_args(case: &Path, target: &str, extra: &[&str]) -> FetchArgs {
    let mut argv: Vec<String> = [
        "fetch",
        "--chain",
        "solana",
        "--rpc",
        "https://rpc.invalid/?api-key=SECRET",
    ]
    .iter()
    .map(|s| s.to_string())
    .collect();
    argv.extend(["--case".to_string(), case.display().to_string()]);
    argv.extend(extra.iter().map(|s| s.to_string()));
    argv.push(target.into());
    match args::parse(&argv).unwrap() {
        Command::Fetch(args) => args,
        other => panic!("not a fetch: {other:?}"),
    }
}

fn run(args: &FetchArgs) -> (Result<burn_cli::Summary, FetchError>, String) {
    let mut out = Vec::new();
    let result = now(fetch_command(recorded(), args, None, &mut out));
    (result, String::from_utf8(out).unwrap())
}

#[test]
fn a_signature_becomes_a_receipt_and_a_transfer_table() {
    let case = scratch("signature");
    let (result, out) = run(&fetch_args(&case, SOL_TRANSFER, &[]));
    let summary = result.unwrap();
    assert_eq!(summary.exit_code(), exit::OK);
    assert_eq!((summary.receipts_new, summary.tables_new), (1, 1));
    assert!(case.join(format!("transfers/{SOL_TRANSFER}.csv")).exists());
    assert!(
        out.contains("Reading Solana mainnet-beta at finalized finality."),
        "{out}"
    );
    let folder = CaseFolder::new(&case);
    for digest in folder.receipt_digests().unwrap() {
        folder.read_receipt(&digest).unwrap();
    }
    // The endpoint, and the key in it, appear nowhere.
    assert!(!out.contains("SECRET") && !out.contains("rpc.invalid"));
    fs::remove_dir_all(case).unwrap();
}

#[test]
fn fetching_again_keeps_what_is_there() {
    let case = scratch("again");
    run(&fetch_args(&case, SOL_TRANSFER, &[])).0.unwrap();
    let (result, _) = run(&fetch_args(&case, SOL_TRANSFER, &[]));
    let summary = result.unwrap();
    // The clock moved, but a receipt with the same digest is the same evidence: kept.
    assert_eq!(
        (
            summary.receipts_new,
            summary.receipts_kept,
            summary.tables_new
        ),
        (0, 1, 0)
    );
    fs::remove_dir_all(case).unwrap();
}

#[test]
fn a_failed_transaction_writes_its_receipt_and_no_table() {
    let case = scratch("failed");
    let (result, out) = run(&fetch_args(&case, FAILED, &[]));
    let summary = result.unwrap();
    assert_eq!((summary.receipts_new, summary.tables_new), (1, 0));
    assert!(out.contains("failed, moved nothing"), "{out}");
    assert!(!case.join("transfers").exists());
    fs::remove_dir_all(case).unwrap();
}

#[test]
fn an_address_brings_its_account_history_and_transactions() {
    let case = scratch("address");
    let (result, out) = run(&fetch_args(&case, PING, &["--limit", "3"]));
    let summary = result.unwrap();
    assert_eq!(summary.exit_code(), exit::OK, "{out}");
    // The account, one history page and three transactions.
    assert_eq!(summary.receipts_new, 5);
    assert_eq!(summary.tables_new, 3);
    assert!(out.contains("history: 3 transactions"), "{out}");
    fs::remove_dir_all(case).unwrap();
}

#[test]
fn a_read_that_cannot_complete_is_a_gap_with_exit_3() {
    let case = scratch("gap");
    // History beyond the recorded page: no recording, so the transport can't answer.
    let (result, out) = run(&fetch_args(&case, PING, &["--limit", "7"]));
    let summary = result.unwrap();
    assert_eq!(summary.exit_code(), exit::INCOMPLETE);
    assert_eq!(summary.incomplete.len(), 1);
    assert!(out.contains("gap  history of"), "{out}");
    // The account was still written.
    assert_eq!(summary.receipts_new, 1);
    fs::remove_dir_all(case).unwrap();
}

#[test]
fn an_endpoint_on_another_cluster_is_refused() {
    let case = scratch("cluster");
    let (result, _) = run(&fetch_args(&case, SOL_TRANSFER, &["--network", "devnet"]));
    match result {
        Err(FetchError::Usage(why)) => assert!(why.contains("serves mainnet-beta"), "{why}"),
        other => panic!("expected a refusal, got {other:?}"),
    }
    assert!(
        !case.exists(),
        "nothing is written for a mislabelled endpoint"
    );
}

#[test]
fn networks_resolve_from_the_genesis_hash() {
    assert_eq!(resolve_network(None, MAINNET).unwrap(), "mainnet-beta");
    assert_eq!(
        resolve_network(Some("mainnet-beta"), MAINNET).unwrap(),
        "mainnet-beta"
    );
    assert!(resolve_network(None, "localGenesis").is_err());
    assert_eq!(
        resolve_network(Some("local"), "localGenesis").unwrap(),
        "local"
    );
    assert!(resolve_network(Some("devnet"), "localGenesis").is_err());
}

#[test]
fn targets_are_told_apart_by_their_decoded_length() {
    assert_eq!(base58_len(SOL_TRANSFER), Some(64));
    assert_eq!(base58_len(PING), Some(32));
    assert_eq!(base58_len("11111111111111111111111111111111"), Some(32));
    assert_eq!(base58_len("not base58 0OIl"), None);
    let case = scratch("neither");
    let (result, _) = run(&fetch_args(&case, "abc", &[]));
    assert!(matches!(result, Err(FetchError::Usage(_))));
}

#[test]
fn arguments_are_checked() {
    let parse = |line: &str| {
        let argv: Vec<String> = line.split_whitespace().map(String::from).collect();
        args::parse(&argv)
    };
    assert!(parse("fetch --rpc x sig").unwrap_err().contains("--chain"));
    assert!(
        parse("fetch --chain evm --rpc x sig")
            .unwrap_err()
            .contains("isn't supported")
    );
    assert!(
        parse("fetch --chain solana sig")
            .unwrap_err()
            .contains("--rpc")
    );
    assert!(parse("fetch --chain solana --rpc x --finality processed sig").is_err());
    assert!(parse("fetch --chain solana --rpc x --limit 0 sig").is_err());
    assert!(parse("fetch --chain solana --rpc x a b").is_err());
    assert!(parse("fetch --chain solana --rpc x --bogus sig").is_err());
    assert!(parse("launch").is_err());
}

#[test]
fn a_caller_hears_each_step_and_can_stop_there() {
    let case = scratch("told");
    let adapter = SolanaAdapter::new(recorded(), "mainnet-beta");
    let folder = CaseFolder::new(&case);
    let target = match fetch_args(&case, PING, &["--limit", "3"]).what {
        What::Target(target) => target,
        What::Window(_) => panic!("not a window"),
    };
    let mut told = Vec::new();
    let summary = now(fetch_told(
        &adapter,
        &folder,
        &target,
        "finalized",
        &mut |step| {
            told.push(step.to_string());
            Ok(())
        },
    ))
    .unwrap();
    // What is told is what the command prints, line for line.
    let printed = run(&fetch_args(&scratch("told-again"), PING, &["--limit", "3"])).1;
    let lines: Vec<_> = printed.lines().skip(1).take(told.len()).collect();
    assert_eq!(told, lines);
    assert!(summary.receipts_new > 1);

    let stopped = scratch("told-stopped");
    let mut transactions = 0;
    let result = now(fetch_told(
        &adapter,
        &CaseFolder::new(&stopped),
        &target,
        "finalized",
        &mut |step| match step {
            Step::Transaction { .. } => {
                transactions += 1;
                Err(FetchError::Stopped)
            }
            _ => Ok(()),
        },
    ));
    assert!(matches!(result, Err(FetchError::Stopped)));
    assert_eq!(transactions, 1);
    // What was read before that is in the case, whole.
    let kept = CaseFolder::new(&stopped);
    let digests = kept.receipt_digests().unwrap();
    assert!(!digests.is_empty() && digests.iter().all(|d| kept.read_receipt(d).is_ok()));
    for name in ["told", "told-again", "told-stopped"] {
        let _ = fs::remove_dir_all(scratch(name));
    }
}
