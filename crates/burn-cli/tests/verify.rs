//! BW-05-08: `burn verify` through the CLI. A case is fetched with a warm cache, then verified
//! against an endpoint whose answers have changed or stopped: verification must see the
//! endpoint, never the cache. No test touches the network.

use std::fs;
use std::path::{Path, PathBuf};
use std::pin::pin;
use std::process::{Command as Process, Output};
use std::task::{Context, Poll, Waker};

use burn_chain_solana::{Recorded, Transport};
use burn_cli::args::{self, Command};
use burn_cli::{FetchArgs, VerifyArgs, exit, fetch_command, verify_command};
use burn_core::receipt::{Json, parse};

const SOL_TRANSFER: &str =
    "5Hfwije2fm1TtUPM3YJ2nokwYEXJFeSz1AjNAB2QSsxt9McjpcAUuCNQ8fPbGJHjxWiDnh7Kn6H3GUjsa9rbH9cv";

fn now<F: Future>(future: F) -> F::Output {
    match pin!(future).poll(&mut Context::from_waker(Waker::noop())) {
        Poll::Ready(output) => output,
        Poll::Pending => panic!("a recorded transport never waits"),
    }
}

fn manifest() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
}

fn recording(name: &str) -> (Vec<u8>, Vec<u8>) {
    let dir = if name == "genesis" {
        manifest().join("tests/recordings")
    } else {
        manifest().join("../burn-chain-solana/tests/recordings")
    };
    (
        fs::read(dir.join(format!("{name}.request.json"))).unwrap(),
        fs::read(dir.join(format!("{name}.response.json"))).unwrap(),
    )
}

/// The genesis hash and the SOL transfer, as recorded on mainnet.
fn recorded() -> Recorded {
    let (genesis_req, genesis) = recording("genesis");
    let (tx_req, tx) = recording("tx-sol-transfer");
    Recorded::default()
        .with(&genesis_req, &genesis)
        .unwrap()
        .with(&tx_req, &tx)
        .unwrap()
}

/// The same endpoint, but the transaction now comes back with `changed` applied.
fn changed(change: impl FnOnce(&mut Json)) -> Recorded {
    let (genesis_req, genesis) = recording("genesis");
    let (tx_req, tx) = recording("tx-sol-transfer");
    let mut response = parse(&tx).unwrap();
    change(&mut response);
    Recorded::default()
        .with(&genesis_req, &genesis)
        .unwrap()
        .with(&tx_req, response.to_canonical().as_bytes())
        .unwrap()
}

/// Answers the genesis hash, then never answers anything else.
struct TimesOut;

impl Transport for TimesOut {
    async fn post(&self, body: &[u8]) -> Result<Vec<u8>, String> {
        if String::from_utf8_lossy(body).contains("getGenesisHash") {
            Ok(recording("genesis").1)
        } else {
            Err("timed out".into())
        }
    }
}

/// Fails the test if anything is sent.
struct NoNetwork;

impl Transport for NoNetwork {
    async fn post(&self, _: &[u8]) -> Result<Vec<u8>, String> {
        panic!("--offline sent a request")
    }
}

fn scratch(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("burn-verify-cli-{}-{name}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    dir
}

fn parsed(argv: &[&str]) -> Command {
    args::parse(&argv.iter().map(|s| s.to_string()).collect::<Vec<_>>()).unwrap()
}

/// Fetches the SOL transfer into `case` through the cache in `cache`, warming it.
fn fetch_warm(case: &Path, cache: &Path) {
    let Command::Fetch(args) = parsed(&[
        "fetch",
        "--chain",
        "solana",
        "--rpc",
        "https://rpc.invalid/",
        "--case",
        case.to_str().unwrap(),
        SOL_TRANSFER,
    ]) else {
        panic!("a fetch")
    };
    let args: FetchArgs = args;
    let summary = now(fetch_command(
        recorded(),
        &args,
        Some(cache.to_path_buf()),
        &mut Vec::new(),
    ))
    .unwrap();
    assert_eq!(summary.receipts_new, 1);
    assert!(
        fs::read_dir(cache.join("requests")).unwrap().count() > 0,
        "the cache is warm"
    );
}

fn verify_args(case: &Path, extra: &[&str]) -> VerifyArgs {
    let mut argv = vec!["verify", case.to_str().unwrap()];
    argv.extend(extra);
    match parsed(&argv) {
        Command::Verify(args) => args,
        other => panic!("not a verify: {other:?}"),
    }
}

fn run<T: Transport>(transport: Option<T>, args: &VerifyArgs) -> (i32, String) {
    let mut out = Vec::new();
    let code = now(verify_command(transport, args, &mut out)).unwrap();
    (code, String::from_utf8(out).unwrap())
}

#[test]
fn a_fetched_case_verifies() {
    let (case, cache) = (scratch("ok"), scratch("ok-cache"));
    fetch_warm(&case, &cache);
    let (code, out) = run(Some(recorded()), &verify_args(&case, &["--rpc", "x"]));
    assert_eq!(code, exit::OK, "{out}");
    assert!(
        out.contains("against Solana mainnet-beta (burn-compare/1)"),
        "{out}"
    );
    assert!(
        out.contains("Chain: 1 match, 0 mismatch, 0 unavailable"),
        "{out}"
    );
}

#[test]
fn a_warm_cache_with_a_changed_remote_response_is_a_mismatch() {
    let (case, cache) = (scratch("changed"), scratch("changed-cache"));
    fetch_warm(&case, &cache);
    let endpoint = changed(|response| {
        let Json::Object(fields) = response else {
            panic!()
        };
        let Some(Json::Object(result)) = fields.get_mut("result") else {
            panic!()
        };
        let Some(Json::Object(meta)) = result.get_mut("meta") else {
            panic!()
        };
        meta.insert("fee".into(), Json::Number("5026".into()));
    });
    let (code, out) = run(Some(endpoint), &verify_args(&case, &["--rpc", "x"]));
    assert_eq!(code, exit::MISMATCH, "{out}");
    assert!(out.contains("result.meta.fee: 5025 -> 5026"), "{out}");
}

#[test]
fn a_warm_cache_with_a_timeout_is_unavailable() {
    let (case, cache) = (scratch("timeout"), scratch("timeout-cache"));
    fetch_warm(&case, &cache);
    let (code, out) = run(Some(TimesOut), &verify_args(&case, &["--rpc", "x"]));
    assert_eq!(code, exit::INCOMPLETE, "{out}");
    assert!(out.contains("chain unavailable"), "{out}");
    assert!(out.contains("timed out"), "{out}");
}

#[test]
fn offline_sends_nothing() {
    let (case, cache) = (scratch("offline"), scratch("offline-cache"));
    fetch_warm(&case, &cache);
    let (code, out) = run(Some(NoNetwork), &verify_args(&case, &["--offline"]));
    assert_eq!(code, exit::OK, "{out}");
    assert!(out.contains("chain not requested"), "{out}");
    assert!(out.contains("Chain: not requested"), "{out}");
}

#[test]
fn json_lists_every_outcome() {
    let (case, cache) = (scratch("json"), scratch("json-cache"));
    fetch_warm(&case, &cache);
    let (code, out) = run(
        Some(recorded()),
        &verify_args(&case, &["--rpc", "x", "--json"]),
    );
    assert_eq!(code, exit::OK);
    let Json::Object(report) = parse(out.trim().as_bytes()).unwrap() else {
        panic!("{out}")
    };
    let Some(Json::Array(receipts)) = report.get("receipts") else {
        panic!("{out}")
    };
    assert_eq!(receipts.len(), 1);
    assert!(out.contains(r#""subject":"5Hfwije2"#), "{out}");
}

#[test]
fn an_endpoint_on_another_cluster_stops_the_run() {
    let (case, cache) = (scratch("cluster"), scratch("cluster-cache"));
    fetch_warm(&case, &cache);
    let mut out = Vec::new();
    let result = now(verify_command(
        Some(recorded()),
        &verify_args(&case, &["--rpc", "x", "--network", "devnet"]),
        &mut out,
    ));
    assert!(
        result
            .unwrap_err()
            .to_string()
            .contains("serves mainnet-beta, not devnet")
    );
}

#[test]
fn arguments() {
    let fails = |argv: &[&str]| {
        args::parse(&argv.iter().map(|s| s.to_string()).collect::<Vec<_>>()).unwrap_err()
    };
    assert!(fails(&["verify", "case"]).contains("--rpc"));
    assert!(fails(&["verify", "case", "--offline", "--rpc", "x"]).contains("no `--rpc`"));
    assert!(fails(&["verify", "--offline"]).contains("case folder"));
    assert!(fails(&["verify", "a", "b", "--offline"]).contains("one case folder"));
}

fn burn(args: &[&str]) -> Output {
    Process::new(env!("CARGO_BIN_EXE_burn"))
        .args(args)
        .output()
        .unwrap()
}

#[test]
fn the_binary_verifies_offline_and_documents_its_exit_codes() {
    let help = burn(&["verify", "--help"]);
    assert_eq!(help.status.code(), Some(0));
    let text = String::from_utf8_lossy(&help.stdout);
    assert!(
        text.starts_with("burn verify:") && text.contains("Exit codes"),
        "{text}"
    );

    let golden = manifest().join("../burn-core/tests/case-folder");
    let output = burn(&["verify", golden.to_str().unwrap(), "--offline"]);
    let text = String::from_utf8_lossy(&output.stdout);
    assert_eq!(output.status.code(), Some(0), "{text}");
    assert!(text.contains("6 receipts. Stored: 6 match"), "{text}");

    let missing = burn(&["verify", scratch("nowhere").to_str().unwrap(), "--offline"]);
    assert_eq!(missing.status.code(), Some(1));
    assert!(String::from_utf8_lossy(&missing.stderr).contains("isn't a case folder"));
}
