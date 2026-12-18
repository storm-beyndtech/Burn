//! BW-05-06: the case-folder writer (ADR-042).
//!
//! The writer runs on real recorded mainnet reads (through the Solana adapter) and must
//! reproduce `tests/case-folder/` byte for byte. That folder is what the TypeScript side checks
//! against the case-format JSON Schema with ajv, and loads through FixtureSource
//! (`packages/case-model/test/rust-case-folder.test.ts`). So everything the writer writes is
//! what the schema validated. To regenerate it after a deliberate change, run with
//! `BURN_UPDATE_GOLDEN=1`.

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::pin::pin;
use std::task::{Context, Poll, Waker};

use burn_chain_solana::{Recorded, SolanaAdapter};
use burn_core::case::{CaseError, CaseFolder, TRANSFER_COLUMNS, Written};
use burn_core::chain::{Address, ChainAdapter, TxId};

const F: &str = "finalized";
const SOL_TRANSFER: &str =
    "5Hfwije2fm1TtUPM3YJ2nokwYEXJFeSz1AjNAB2QSsxt9McjpcAUuCNQ8fPbGJHjxWiDnh7Kn6H3GUjsa9rbH9cv";
const SWAP: &str =
    "3fHMH7DkvQoZA5FVgYy6rW78keehwcZmna8N4D9MrE37xRspL83CFXnb8oBik9Gh2xkK8jYSDEcYNWzSTFVawbHW";
const FAILED: &str =
    "64fR2kDVBhcvpq7vPx91Abs6hFkNH4dw1wfNjJDnoVPZzg4skovEXgBKWhLtF5L51e2hiiutSZzKvcd4vHAyinWY";
const PING: &str = "ping6gwBZx1ccMMFyLgkVSupUmujYrFidEXuNRPq989";

fn now<F: Future>(future: F) -> F::Output {
    match pin!(future).poll(&mut Context::from_waker(Waker::noop())) {
        Poll::Ready(output) => output,
        Poll::Pending => panic!("a recorded transport never waits"),
    }
}

fn manifest() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
}

fn golden() -> PathBuf {
    manifest().join("tests/case-folder")
}

fn scratch(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("burn-case-{}-{name}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    dir
}

/// Fetches three transactions, an account and the anchor from the recordings, and writes them.
fn write_case(root: &Path) -> Vec<Written> {
    let recordings = manifest().join("../burn-chain-solana/tests/recordings");
    let adapter = SolanaAdapter::new(Recorded::from_dir(recordings).unwrap(), "mainnet-beta")
        .with_clock(|| "2026-12-18T21:30:00Z".into());
    let folder = CaseFolder::new(root);
    let mut written = Vec::new();
    for id in [SOL_TRANSFER, SWAP, FAILED] {
        let (tx, receipts) = now(adapter.transaction(&TxId(id.into()), F))
            .unwrap()
            .into_parts();
        for receipt in &receipts {
            written.push(folder.write_receipt(receipt).unwrap());
        }
        let tx = tx.expect("recorded transaction");
        written.push(folder.write_transfers(&tx, &receipts[0]).unwrap());
    }
    let (_, receipts) = now(adapter.account(&Address(PING.into()), F))
        .unwrap()
        .into_parts();
    let (_, anchor) = now(adapter.anchor(F)).unwrap().into_parts();
    for receipt in receipts.iter().chain(&anchor) {
        written.push(folder.write_receipt(receipt).unwrap());
    }
    written
}

/// Every file under `root`, by path relative to it with `/` separators.
fn files(root: &Path) -> BTreeMap<String, Vec<u8>> {
    fn walk(root: &Path, dir: &Path, out: &mut BTreeMap<String, Vec<u8>>) {
        for entry in fs::read_dir(dir).unwrap() {
            let path = entry.unwrap().path();
            if path.is_dir() {
                walk(root, &path, out);
            } else {
                let name = path
                    .strip_prefix(root)
                    .unwrap()
                    .to_string_lossy()
                    .replace('\\', "/");
                out.insert(name, fs::read(&path).unwrap());
            }
        }
    }
    let mut out = BTreeMap::new();
    walk(root, root, &mut out);
    out
}

#[test]
fn the_writer_reproduces_the_checked_in_case_folder() {
    let dir = scratch("golden");
    write_case(&dir);
    if std::env::var_os("BURN_UPDATE_GOLDEN").is_some() {
        let _ = fs::remove_dir_all(golden());
        for (name, bytes) in files(&dir) {
            let path = golden().join(&name);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, bytes).unwrap();
        }
    }
    let written = files(&dir);
    let expected = files(&golden());
    assert_eq!(
        written.keys().collect::<Vec<_>>(),
        expected.keys().collect::<Vec<_>>()
    );
    for (name, bytes) in &written {
        assert!(
            expected[name] == *bytes,
            "{name} differs from the golden copy"
        );
    }
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn what_was_written_is_never_rewritten() {
    let dir = scratch("twice");
    let first = write_case(&dir);
    let before = files(&dir);
    let second = write_case(&dir);
    assert_eq!(files(&dir), before);
    assert!(first.iter().all(|w| !matches!(w, Written::Kept(_))));
    for (a, b) in first.iter().zip(&second) {
        match (a, b) {
            (Written::New(x), Written::Kept(y)) => assert_eq!(x, y),
            (Written::Nothing, Written::Nothing) => {}
            other => panic!("expected the second write to keep the first: {other:?}"),
        }
    }
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn every_receipt_reads_back_and_checks() {
    let folder = CaseFolder::new(golden());
    let digests = folder.receipt_digests().unwrap();
    // Three transactions, an account, and the anchor's slot and block.
    assert_eq!(digests.len(), 6);
    for digest in digests {
        let receipt = folder.read_receipt(&digest).unwrap();
        assert_eq!(receipt.digest().unwrap().to_hex(), digest);
    }
}

#[test]
fn a_failed_transaction_writes_its_receipt_but_no_table() {
    let names: Vec<_> = files(&golden()).into_keys().collect();
    assert!(
        names
            .iter()
            .any(|n| n == &format!("transfers/{SOL_TRANSFER}.csv"))
    );
    assert!(names.iter().any(|n| n == &format!("transfers/{SWAP}.csv")));
    assert!(!names.iter().any(|n| n.contains(FAILED)));
    let receipts = CaseFolder::new(golden()).receipt_digests().unwrap();
    let failed = receipts.iter().any(|d| {
        let receipt = CaseFolder::new(golden()).read_receipt(d).unwrap();
        receipt.params.contains(FAILED)
    });
    assert!(failed, "the failed transaction's receipt is kept");
}

#[test]
fn a_transfer_table_has_every_column_and_cites_its_receipt() {
    let table = fs::read_to_string(golden().join(format!("transfers/{SWAP}.csv"))).unwrap();
    let mut lines = table.lines();
    assert_eq!(lines.next().unwrap(), TRANSFER_COLUMNS.join(","));
    let rows: Vec<Vec<&str>> = lines.map(|l| l.split(',').collect()).collect();
    assert_eq!(rows.len(), 9);
    assert!(rows.iter().all(|r| r.len() == TRANSFER_COLUMNS.len()));
    // A SOL leg in lamports, a token leg in base units with its mint.
    assert_eq!(rows[0][4], "754475");
    assert_eq!(rows[0][5..7], ["", ""]);
    assert_eq!(rows[1][4], "");
    assert_eq!(rows[1][5], "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
    assert_eq!(rows[1][6], "6053220");
    assert_eq!(rows[0][1], "2026-12-18T20:21:33Z");
    assert_eq!(rows[0][8], "AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51");
    let digest = rows[0][9].strip_prefix("sha256:").unwrap();
    assert!(golden().join(format!("receipts/{digest}.json")).exists());
}

#[test]
fn a_changed_byte_or_field_is_a_mismatch() {
    let digest = CaseFolder::new(golden()).receipt_digests().unwrap()[0].clone();
    let fresh = |name: &str| {
        let dir = scratch(name);
        for (file, bytes) in files(&golden()) {
            let path = dir.join(file);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, bytes).unwrap();
        }
        dir
    };
    let check = |dir: &Path, expect: &str| {
        match CaseFolder::new(dir).read_receipt(&digest) {
            Err(CaseError::Mismatch { what, .. }) => assert!(what.starts_with(expect), "{what}"),
            other => panic!("expected a {expect} mismatch, got {other:?}"),
        }
        fs::remove_dir_all(dir).unwrap();
    };

    let dir = fresh("bytes");
    let response = dir.join(format!("receipts/{digest}.response.json"));
    let mut bytes = fs::read(&response).unwrap();
    bytes[20] ^= 0x01;
    fs::write(&response, bytes).unwrap();
    check(&dir, "rawDigest");

    let dir = fresh("params");
    let file = dir.join(format!("receipts/{digest}.json"));
    let text = fs::read_to_string(&file).unwrap();
    fs::write(&file, text.replacen("\"finalized\"", "\"confirmed\"", 1)).unwrap();
    check(&dir, "requestKey");

    let dir = fresh("renamed");
    let other = CaseFolder::new(golden()).receipt_digests().unwrap()[1].clone();
    let receipts = dir.join("receipts");
    for suffix in [".json", ".response.json"] {
        fs::remove_file(receipts.join(format!("{digest}{suffix}"))).unwrap();
        fs::rename(
            receipts.join(format!("{other}{suffix}")),
            receipts.join(format!("{digest}{suffix}")),
        )
        .unwrap();
    }
    check(&dir, "the file name");
}
