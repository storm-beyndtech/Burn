//! BW-05-18: `burn verify` on a case with a window. No test touches the network.

mod chain;

use std::fs;
use std::path::{Path, PathBuf};
use std::rc::Rc;

use burn_cli::args::{self, Command};
use burn_cli::{exit, fetch_command, verify_command};

use chain::{Node, Wire, node, now, scratch};

fn parse(line: &str) -> Command {
    let argv: Vec<String> = line.split_whitespace().map(String::from).collect();
    args::parse(&argv).unwrap()
}

/// A case with a window of slots 10 to 19: nine blocks and one skipped slot.
fn fetched(name: &str, node: Node) -> PathBuf {
    let case = scratch(name);
    let line = format!(
        "fetch --chain solana --rpc x --case {} --from 10 --to 20",
        case.display()
    );
    let Command::Fetch(args) = parse(&line) else {
        panic!("not a fetch")
    };
    now(fetch_command(
        Wire(Rc::new(node)),
        &args,
        None,
        &mut Vec::new(),
    ))
    .unwrap();
    case
}

/// Verifies against `node`, which must be asked for every block, or offline without one. Returns the exit code and what was printed.
fn verified(case: &Path, node: Option<Node>, extra: &str) -> (i32, String) {
    let how = if node.is_some() {
        "--rpc x"
    } else {
        "--offline"
    };
    let Command::Verify(args) = parse(&format!("verify {} {how} {extra}", case.display())) else {
        panic!("not a verify")
    };
    let node = node.map(Rc::new);
    let wire = node.as_ref().map(|node| Wire(Rc::clone(node)));
    let mut out = Vec::new();
    let code = now(verify_command(wire, &args, &mut out)).unwrap();
    if let Some(node) = node {
        let mut asked = node.whole_blocks();
        asked.sort_unstable();
        asked.dedup();
        assert_eq!(asked, [10, 11, 12, 13, 14, 15, 16, 18, 19]);
    }
    (code, String::from_utf8(out).unwrap())
}

fn file(case: &Path, name: &str) -> PathBuf {
    case.join("windows/mainnet-beta-10-20").join(name)
}

fn edit(path: &Path, from: &str, to: &str) {
    let text = fs::read_to_string(path).unwrap();
    assert!(text.contains(from), "{from:?} isn't in {text}");
    fs::write(path, text.replacen(from, to, 1)).unwrap();
}

#[test]
fn a_window_verifies_against_the_chain_and_offline() {
    let case = fetched("match", node());
    let (code, out) = verified(&case, Some(node()), "");
    assert_eq!(code, exit::OK, "{out}");
    assert!(
        out.contains("9 blocks. Stored: 9 match, 0 mismatch, 0 missing. Chain: 9 match"),
        "{out}"
    );
    let (code, out) = verified(&case, None, "");
    assert_eq!(code, exit::OK, "{out}");
    assert!(out.contains("Chain: not requested"), "{out}");
    let (_, json) = verified(&case, Some(node()), "--json");
    assert!(json.contains(r#""rules":"burn-window/1""#), "{json}");
    assert_eq!(json.matches(r#""method":"getBlock""#).count(), 10);
    fs::remove_dir_all(case).unwrap();
}

#[test]
fn a_node_that_words_the_same_block_differently_confirms_it() {
    let case = fetched("wordy", node());
    let other = Node {
        wordy: true,
        ..node()
    };
    let (code, out) = verified(&case, Some(other), "");
    assert_eq!(code, exit::OK, "{out}");
    assert!(out.contains("Chain: 9 match"), "{out}");
    fs::remove_dir_all(case).unwrap();
}

#[test]
fn a_block_that_says_something_else_is_a_mismatch() {
    let case = fetched("other", node());
    let mut other = node();
    other.blocks.get_mut(&12).unwrap().payments[0].2 = 13;
    let (code, out) = verified(&case, Some(other), "");
    assert_eq!(code, exit::MISMATCH);
    assert!(out.contains("8 match, 1 mismatch"), "{out}");
    assert!(out.contains("table: sha256:"), "{out}");
    fs::remove_dir_all(case).unwrap();
}

#[test]
fn a_block_that_cannot_be_read_is_unavailable_and_never_a_pass() {
    let case = fetched("gone", node());
    let mut other = node();
    other.lost = [12].into();
    let (code, out) = verified(&case, Some(other), "");
    assert_eq!(code, exit::INCOMPLETE);
    assert!(out.contains("8 match, 0 mismatch, 1 unavailable"), "{out}");
    fs::remove_dir_all(case).unwrap();
}

#[test]
fn a_block_that_fails_once_is_asked_for_again() {
    let case = fetched("once", node());
    let other = node();
    other.failing.borrow_mut().insert(12, 1);
    let (code, out) = verified(&case, Some(other), "");
    assert_eq!(code, exit::OK, "{out}");
    fs::remove_dir_all(case).unwrap();
}

#[test]
fn a_changed_table_is_caught_offline() {
    let case = fetched("table", node());
    edit(&file(&case, "blocks/12.csv"), "payee", "other");
    let (code, out) = verified(&case, None, "");
    assert_eq!(code, exit::MISMATCH);
    assert!(out.contains("Stored: 8 match, 1 mismatch"), "{out}");
    // The chain still agrees with the record, and the two answers stay apart.
    let (code, out) = verified(&case, Some(node()), "");
    assert_eq!(code, exit::MISMATCH);
    assert!(out.contains("Chain: 9 match"), "{out}");
    fs::remove_dir_all(case).unwrap();
}

#[test]
fn a_table_and_record_changed_together_are_caught_by_the_chain() {
    let case = fetched("both", node());
    // Someone takes the payment out and makes the record agree.
    let table = file(&case, "blocks/12.csv");
    let text = fs::read_to_string(&table).unwrap();
    let header = format!("{}\n", text.lines().next().unwrap());
    fs::write(&table, &header).unwrap();
    let digest = |text: &str| {
        let digest = burn_core::receipt::Sha256Digest::of(text.as_bytes());
        digest.to_hex()
    };
    let record = file(&case, "blocks/12.json");
    edit(&record, &digest(&text), &digest(&header));
    edit(&record, "\"transfers\": 1", "\"transfers\": 0");
    edit(
        &file(&case, "window.json"),
        "\"transfers\": 9",
        "\"transfers\": 8",
    );
    assert_eq!(verified(&case, None, "").0, exit::OK);
    let (code, out) = verified(&case, Some(node()), "");
    assert_eq!(code, exit::MISMATCH);
    assert!(out.contains("transfers: 0 -> 1"), "{out}");
    fs::remove_dir_all(case).unwrap();
}

#[test]
fn a_summary_must_follow_from_its_blocks() {
    // A block goes missing after the summary was written.
    let case = fetched("summary", node());
    fs::remove_file(file(&case, "blocks/12.json")).unwrap();
    let (code, out) = verified(&case, None, "");
    assert_eq!(code, exit::MISMATCH);
    assert!(out.contains("doesn't follow from the blocks"), "{out}");
    fs::remove_dir_all(case).unwrap();

    // A gap is written out of the summary.
    let mut node = node();
    node.lost = [13].into();
    let case = fetched("hidden", node);
    let (code, out) = verified(&case, None, "");
    assert_eq!(code, exit::OK, "a stated gap isn't a failed check: {out}");
    assert!(out.contains("not covered: slot 13"), "{out}");
    let summary = file(&case, "window.json");
    edit(&summary, "\"notRead\": 1", "\"notRead\": 0");
    edit(&summary, "\"skipped\": 1", "\"skipped\": 2");
    assert_eq!(verified(&case, None, "").0, exit::MISMATCH);
    fs::remove_dir_all(case).unwrap();
}

#[test]
fn a_closing_block_that_skips_more_than_the_chain_does_is_caught() {
    // The window's last slots rest on the block after it.
    let case = fetched("closing", node());
    let mut other = node();
    other.blocks.get_mut(&20).unwrap().parent = 18;
    let (code, out) = verified(&case, Some(other), "");
    assert_eq!(code, exit::MISMATCH);
    assert!(out.contains("closedBy.parent.slot: 19 -> 18"), "{out}");
    fs::remove_dir_all(case).unwrap();
}
