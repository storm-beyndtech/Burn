//! BW-05-16: windows in the case folder (ADR-053).
//!
//! `tests/window-folder/` is the writer's golden output, made from recorded mainnet transactions
//! in made-up blocks. The TypeScript side checks it against the case-format JSON Schema
//! (`packages/case-model/test/window.test.ts`). To regenerate it after a deliberate change, run
//! with `BURN_UPDATE_GOLDEN=1`.

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::pin::pin;
use std::task::{Context, Poll, Waker};

use burn_chain_solana::{Recorded, SolanaAdapter, SolanaBlock};
use burn_core::case::{
    BlockRecord, Bound, CaseError, CaseFolder, Gap, Link, NOT_SHOWN, WINDOW_COLUMNS, WindowFolder,
    WindowRecord, settle, unix_seconds,
};
use burn_core::receipt::{ChainKind, Json, Receipt, Sha256Digest, parse};

const F: &str = "finalized";
const FROM: u64 = 483_134_774;
const TO: u64 = 483_134_782;
const TIME: i64 = 1_797_625_293;

fn now<F: Future>(future: F) -> F::Output {
    match pin!(future).poll(&mut Context::from_waker(Waker::noop())) {
        Poll::Ready(output) => output,
        Poll::Pending => panic!("a recorded transport never waits"),
    }
}

fn manifest() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
}

fn scratch(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("burn-window-{}-{name}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    dir
}

/// The three recorded transactions, as a block lists them.
fn recorded() -> Vec<String> {
    ["tx-sol-transfer", "tx-token-swap", "tx-failed"]
        .iter()
        .map(|name| {
            let path = format!("../burn-chain-solana/tests/recordings/{name}.response.json");
            let Json::Object(mut response) =
                parse(&fs::read(manifest().join(path)).unwrap()).unwrap()
            else {
                panic!("not an object")
            };
            let Some(Json::Object(mut tx)) = response.remove("result") else {
                panic!("no result")
            };
            tx.remove("slot");
            tx.remove("blockTime");
            Json::Object(tx).to_canonical()
        })
        .collect()
}

/// A block at `slot` built on `parent`, read through the adapter. Hashes are `hash-<slot>`.
fn block(slot: u64, parent: u64, transactions: &[String]) -> (SolanaBlock, Receipt) {
    let request = format!(
        r#"{{"id":1,"jsonrpc":"2.0","method":"getBlock","params":[{slot},{{"commitment":"finalized","encoding":"jsonParsed","maxSupportedTransactionVersion":1,"rewards":false,"transactionDetails":"full"}}]}}"#
    );
    let response = format!(
        r#"{{"jsonrpc":"2.0","id":1,"result":{{"blockTime":{},"blockhash":"hash-{slot}","parentSlot":{parent},"previousBlockhash":"hash-{parent}","transactions":[{}]}}}}"#,
        TIME + i64::try_from(slot - FROM).unwrap() / 2,
        transactions.join(",")
    );
    let recorded = Recorded::default()
        .with(request.as_bytes(), response.as_bytes())
        .unwrap();
    let adapter =
        SolanaAdapter::new(recorded, "mainnet-beta").with_clock(|| "2026-12-30T00:00:00Z".into());
    let (block, mut receipts) = now(adapter.block_transfers(slot, F)).unwrap().into_parts();
    (block, receipts.remove(0))
}

fn folder(case: &Path) -> WindowFolder {
    CaseFolder::new(case)
        .window(ChainKind::Solana, "mainnet-beta", F, FROM, TO)
        .unwrap()
}

/// The first block at or after the end, built on 779.
fn closing() -> Link {
    Link {
        number: 483_134_783,
        hash: "hash-483134783".into(),
        parent_number: 483_134_779,
        parent_hash: "hash-483134779".into(),
        time: Some(TIME + 4),
    }
}

/// Eight slots: a quiet block, a skipped slot, the recorded transactions, a quiet block, a block
/// that couldn't be read, another quiet one, and two slots the closing block shows were skipped.
fn write_window(case: &Path) -> (WindowFolder, WindowRecord) {
    let folder = folder(case);
    let mut blocks = BTreeMap::new();
    for (slot, parent, transactions) in [
        (FROM, FROM - 1, vec![]),
        (FROM + 2, FROM, recorded()),
        (FROM + 3, FROM + 2, vec![]),
        (FROM + 5, FROM + 4, vec![]),
    ] {
        let (block, receipt) = block(slot, parent, &transactions);
        blocks.insert(slot, folder.write_block(&block, &receipt).unwrap());
    }
    let why = BTreeMap::from([(FROM + 4, "transport: timed out".to_string())]);
    let receipt = Sha256Digest::of(b"the closing block's header");
    let window = WindowRecord::new(
        Bound {
            number: FROM,
            time: Some(TIME),
            receipts: vec![Sha256Digest::of(b"the first block's header")],
        },
        Bound::slot(TO),
        &blocks,
        Some((closing(), receipt)),
        &why,
    );
    folder.write_summary(&window).unwrap();
    (folder, window)
}

/// Every file under `root`, by path relative to it with `/` separators.
fn files(root: &Path) -> BTreeMap<String, Vec<u8>> {
    fn walk(root: &Path, dir: &Path, out: &mut BTreeMap<String, Vec<u8>>) {
        for entry in fs::read_dir(dir).unwrap() {
            let path = entry.unwrap().path();
            if path.is_dir() {
                walk(root, &path, out);
            } else {
                let name = path.strip_prefix(root).unwrap().to_string_lossy();
                out.insert(name.replace('\\', "/"), fs::read(&path).unwrap());
            }
        }
    }
    let mut out = BTreeMap::new();
    walk(root, root, &mut out);
    out
}

#[test]
fn the_writer_reproduces_the_checked_in_window() {
    let case = scratch("golden");
    write_window(&case);
    let golden = manifest().join("tests/window-folder");
    if std::env::var_os("BURN_UPDATE_GOLDEN").is_some() {
        let _ = fs::remove_dir_all(&golden);
        for (name, bytes) in files(&case) {
            let path = golden.join(&name);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, bytes).unwrap();
        }
    }
    let (written, expected) = (files(&case), files(&golden));
    assert_eq!(
        written.keys().collect::<Vec<_>>(),
        expected.keys().collect::<Vec<_>>()
    );
    for (name, bytes) in &written {
        assert!(*bytes == expected[name], "{name} differs from the golden");
    }
    fs::remove_dir_all(case).unwrap();
}

#[test]
fn a_window_reads_back_as_it_was_written() {
    let case = scratch("back");
    let (folder, window) = write_window(&case);
    let windows = CaseFolder::new(&case).windows().unwrap();
    assert_eq!(windows, [(folder.clone(), window.clone())]);
    assert_eq!(
        folder.block_numbers().unwrap(),
        [FROM, FROM + 2, FROM + 3, FROM + 5]
    );
    let block = folder.read_block(FROM + 2).unwrap().unwrap();
    assert_eq!((block.transactions, block.failed), (3, 1));
    // The table has a row for every transfer and the columns the graph's tables have, less one.
    let table = fs::read_to_string(
        case.join(folder.path())
            .join(format!("blocks/{}.csv", FROM + 2)),
    )
    .unwrap();
    assert_eq!(table.lines().next().unwrap(), WINDOW_COLUMNS.join(","));
    assert_eq!(table.lines().count() as u64, block.transfers + 1);
    // Nothing moved, and there's a table that says so; the block not read has no file at all.
    assert_eq!(folder.read_block(FROM).unwrap().unwrap().transfers, 0);
    assert_eq!(folder.read_block(FROM + 4).unwrap(), None);
    assert!(
        CaseFolder::new(case.join("nowhere"))
            .windows()
            .unwrap()
            .is_empty()
    );
    fs::remove_dir_all(case).unwrap();
}

#[test]
fn every_slot_is_read_proved_empty_or_a_gap() {
    let case = scratch("settled");
    let (_, window) = write_window(&case);
    let settled = &window.settled;
    // 775, 780 and 781 were skipped: the block after each names an earlier parent.
    assert_eq!(
        (settled.read, settled.skipped, window.not_read()),
        (4, 3, 1)
    );
    assert_eq!(
        settled.gaps,
        [Gap {
            from: FROM + 4,
            to: FROM + 5,
            why: "transport: timed out".into()
        }]
    );
    let runs: Vec<_> = settled.runs.iter().map(|r| (r.from, r.to)).collect();
    assert_eq!(runs, [(FROM, FROM + 4), (FROM + 5, TO)]);
    // The first run starts at the time asked for, and stops before its last block's second, which
    // the missing block may share. The second starts after its first block's second, for the same
    // reason.
    assert_eq!(settled.runs[0].time, Some((TIME, TIME + 1)));
    assert_eq!(settled.runs[1].time, Some((TIME + 3, TIME + 4)));
    fs::remove_dir_all(case).unwrap();
}

/// Records for quiet blocks at `(slot, parent)`.
fn quiet(links: &[(u64, u64)]) -> BTreeMap<u64, BlockRecord> {
    let case = scratch("quiet");
    let folder = folder(&case);
    links
        .iter()
        .map(|&(slot, parent)| {
            let (block, receipt) = block(slot, parent, &[]);
            (slot, folder.record(&block, &receipt).unwrap().0)
        })
        .collect()
}

#[test]
fn nothing_is_empty_until_a_block_shows_it() {
    let bounds = (Bound::slot(FROM), Bound::slot(FROM + 4));
    let gap = |from: u64, to: u64, why: &str| Gap {
        from: FROM + from,
        to: FROM + to,
        why: why.into(),
    };
    // Nothing read: one gap, the whole window.
    let none = settle(
        &bounds.0,
        &bounds.1,
        &BTreeMap::new(),
        None,
        &BTreeMap::new(),
    );
    assert_eq!((none.read, none.skipped), (0, 0));
    assert_eq!(none.gaps, [gap(0, 4, NOT_SHOWN)]);

    // A block at 2 built on one before the window settles 0 and 1. Nothing settles 3.
    let one = quiet(&[(FROM + 2, FROM - 1)]);
    let settled = settle(&bounds.0, &bounds.1, &one, None, &BTreeMap::new());
    assert_eq!((settled.read, settled.skipped), (1, 2));
    assert_eq!(settled.gaps, [gap(3, 4, NOT_SHOWN)]);
}

#[test]
fn a_block_the_nodes_list_left_out_is_named_by_the_next_one() {
    let blocks = quiet(&[(FROM, FROM - 1), (FROM + 3, FROM + 2)]);
    let (from, to) = (Bound::slot(FROM), Bound::slot(FROM + 4));
    let settled = settle(&from, &to, &blocks, None, &BTreeMap::new());
    assert_eq!(settled.parents_missing, [FROM + 2]);
    assert!(settled.gaps[1].why.contains("wasn't read"), "{settled:?}");
    // 1 stays open: only 2 can say what it was built on.
    assert_eq!(
        (settled.gaps[0].from, settled.gaps[0].to),
        (FROM + 1, FROM + 2)
    );
}

#[test]
fn reads_that_contradict_each_other_are_a_gap() {
    let (from, to) = (Bound::slot(FROM), Bound::slot(FROM + 3));
    // 2 says it was built on 0, and yet a block was read at 1.
    let mut blocks = quiet(&[(FROM, FROM - 1), (FROM + 1, FROM), (FROM + 2, FROM)]);
    let settled = settle(&from, &to, &blocks, None, &BTreeMap::new());
    assert_eq!((settled.read, settled.gaps.len()), (2, 1));
    assert!(settled.gaps[0].why.contains("says the slot was skipped"));

    // 1 was built on another block at 0 than the one read.
    blocks = quiet(&[(FROM, FROM - 1), (FROM + 1, FROM), (FROM + 2, FROM + 1)]);
    blocks.get_mut(&(FROM + 1)).unwrap().link.parent_hash = "another".into();
    let settled = settle(&from, &to, &blocks, None, &BTreeMap::new());
    assert_eq!(settled.gaps[0].from, FROM);
    assert!(settled.gaps[0].why.contains("isn't the one"), "{settled:?}");
}

#[test]
fn a_changed_or_missing_table_is_caught() {
    let case = scratch("changed");
    let (folder, _) = write_window(&case);
    let csv = case
        .join(folder.path())
        .join(format!("blocks/{}.csv", FROM + 2));
    let table = fs::read_to_string(&csv).unwrap();
    fs::write(&csv, table.replacen("transfer", "Transfer", 1)).unwrap();
    assert!(matches!(
        folder.read_block(FROM + 2),
        Err(CaseError::Mismatch { .. })
    ));
    fs::remove_file(&csv).unwrap();
    assert!(matches!(
        folder.read_block(FROM + 2),
        Err(CaseError::Invalid { .. })
    ));
    // Writing it again mends it.
    let (block, receipt) = block(FROM + 2, FROM, &recorded());
    folder.write_block(&block, &receipt).unwrap();
    assert!(folder.read_block(FROM + 2).unwrap().is_some());
    assert_eq!(fs::read_to_string(&csv).unwrap(), table);
    // No half-written file is left behind.
    assert!(files(&case).keys().all(|name| !name.ends_with(".part")));
    fs::remove_dir_all(case).unwrap();
}

#[test]
fn a_network_that_would_leave_the_folder_is_refused() {
    let case = CaseFolder::new("anywhere");
    for network in ["", "../up", "a/b", "a b"] {
        let window = case.window(ChainKind::Solana, network, F, 1, 2);
        assert!(window.is_err(), "{network:?}");
    }
}

#[test]
fn times_are_read_with_their_offset_and_checked() {
    assert_eq!(unix_seconds("1970-01-01T00:00:00Z"), Some(0));
    assert_eq!(unix_seconds("2000-02-29T00:00:00Z"), Some(951_782_400));
    assert_eq!(unix_seconds("2026-12-18T20:21:33Z"), Some(TIME));
    // The same moment an hour ahead of UTC, and five and a half behind.
    assert_eq!(unix_seconds("2026-12-18T21:21:33+01:00"), Some(TIME));
    assert_eq!(unix_seconds("2026-12-18T14:51:33-05:30"), Some(TIME));
    for bad in [
        "2026-12-18",
        "2026-12-18T20:21:33",
        "2026-12-18 20:21:33Z",
        "2026-02-30T00:00:00Z",
        "2026-13-01T00:00:00Z",
        "2026-12-18T24:00:00Z",
        "2026-12-18T20:21:33.5Z",
        "2026-12-18T20:21:33+0100",
        "",
    ] {
        assert_eq!(unix_seconds(bad), None, "{bad:?}");
    }
}
