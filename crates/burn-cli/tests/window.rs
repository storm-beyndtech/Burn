//! BW-05-17: `burn fetch --from --to` against a made-up node. No test touches the network.

mod chain;

use std::fs;
use std::path::Path;
use std::rc::Rc;

use burn_cli::args::{self, Command, Moment, What};
use burn_cli::{FetchArgs, FetchError, Summary, case_show, exit, fetch_command};
use burn_core::case::{CaseFolder, WindowFolder, WindowRecord};

use chain::{Node, START, Wire, node, now, scratch};

fn parse(line: &str) -> Result<Command, String> {
    let argv: Vec<String> = line.split_whitespace().map(String::from).collect();
    args::parse(&argv)
}

fn window_args(case: &Path, from: &str, to: &str, extra: &str) -> FetchArgs {
    let line = format!(
        "fetch --chain solana --rpc https://rpc.invalid/?api-key=SECRET --case {} --from {from} --to {to} {extra}",
        case.display()
    );
    match parse(&line).unwrap() {
        Command::Fetch(args) => args,
        other => panic!("not a fetch: {other:?}"),
    }
}

fn run(node: &Rc<Node>, args: &FetchArgs) -> (Result<Summary, FetchError>, String) {
    let mut out = Vec::new();
    let cache = scratch("cache-never-made");
    let wire = Wire(Rc::clone(node));
    let result = now(fetch_command(wire, args, Some(cache.clone()), &mut out));
    assert!(!cache.exists(), "a window never goes through the cache");
    let out = String::from_utf8(out).unwrap();
    (result, out)
}

fn only_window(case: &Path) -> (WindowFolder, WindowRecord) {
    let mut windows = CaseFolder::new(case).windows().unwrap();
    assert_eq!(windows.len(), 1);
    windows.remove(0)
}

#[test]
fn a_window_reads_every_block_and_proves_the_rest_empty() {
    let case = scratch("whole");
    let node = Rc::new(node());
    let (result, out) = run(&node, &window_args(&case, "990", "1020", ""));
    assert_eq!(result.unwrap().exit_code(), exit::OK, "{out}");
    let (folder, window) = only_window(&case);
    // 997, 1000 to 1009 and 1017 were skipped.
    assert_eq!(window.settled.read, 18);
    assert_eq!(window.settled.skipped, 12);
    assert_eq!(window.not_read(), 0);
    assert_eq!(window.transfers, 18);
    assert_eq!(window.closing.as_ref().unwrap().0.number, 1020);
    // Each block was asked for once, and none outside the window.
    let mut asked = node.whole_blocks();
    asked.sort_unstable();
    assert_eq!(asked, folder.block_numbers().unwrap());
    // The closing block's header is an ordinary receipt.
    let receipts = CaseFolder::new(&case).receipt_digests().unwrap();
    assert_eq!(receipts.len(), 1);
    let closing = CaseFolder::new(&case).read_receipt(&receipts[0]).unwrap();
    assert_eq!(closing.anchor.unwrap().number, 1020);
    fs::remove_dir_all(case).unwrap();
}

#[test]
fn a_time_becomes_the_first_slot_at_or_after_it() {
    // Slot 1000 starts second 400, and it was skipped: so were the nine after it.
    for (time, slot) in [(400, 1010), (404, 1010), (405, 1013), (0, 1), (100, 250)] {
        for (to, end) in [(410, 1025), (800, 2000)] {
            if time == 0 && to == 800 {
                continue; // More blocks than one run reads.
            }
            let case = scratch(&format!("time-{time}-{to}"));
            let node = Rc::new(node());
            let at = |seconds: i64| rfc3339(START + seconds);
            let args = window_args(&case, &at(time), &at(to), "--max-blocks 1");
            let (result, out) = run(&node, &args);
            result.unwrap();
            let (_, window) = only_window(&case);
            assert_eq!(window.from.number, slot, "{out}");
            assert_eq!(window.to.number, end, "{out}");
            assert_eq!(window.from.time, Some(START + time));
            // The headers on both sides of each time are kept, and few reads found them.
            assert_eq!(window.from.receipts.len(), 2);
            let folder = CaseFolder::new(&case);
            for digest in window.from.receipts.iter().chain(&window.to.receipts) {
                folder.read_receipt(&digest.to_hex()).unwrap();
            }
            let asked = node.asked.borrow().len();
            assert!(asked < 80, "{asked} requests to place two times");
            fs::remove_dir_all(case).unwrap();
        }
    }
}

/// Whole seconds after 2027-01-15T08:00:00Z, which is [`START`].
fn rfc3339(unix: i64) -> String {
    let seconds = unix - START;
    format!("2027-01-15T08:{:02}:{:02}Z", seconds / 60, seconds % 60)
}

#[test]
fn a_block_the_list_left_out_is_found_by_the_one_after_it() {
    let case = scratch("unlisted");
    let mut node = node();
    node.unlisted = [12, 13].into();
    let node = Rc::new(node);
    let (result, out) = run(&node, &window_args(&case, "10", "20", ""));
    assert_eq!(result.unwrap().exit_code(), exit::OK, "{out}");
    let (_, window) = only_window(&case);
    assert_eq!((window.settled.read, window.settled.skipped), (9, 1));
    fs::remove_dir_all(case).unwrap();
}

#[test]
fn a_block_the_node_lost_is_a_gap_and_never_an_empty_slot() {
    let case = scratch("lost");
    let mut node = node();
    node.lost = [13].into();
    let node = Rc::new(node);
    let (result, out) = run(&node, &window_args(&case, "10", "20", ""));
    // The node says slot 13 "was skipped, or missing". The block at 14 says it wasn't skipped.
    let summary = result.unwrap();
    assert_eq!(summary.exit_code(), exit::INCOMPLETE);
    let (folder, window) = only_window(&case);
    assert_eq!(window.not_read(), 1);
    assert_eq!(window.settled.gaps[0].from, 13);
    // The endpoint's own words can hold anything, so the case keeps only the code.
    assert_eq!(window.settled.gaps[0].why, "unavailable: JSON-RPC -32009");
    let stored = fs::read_to_string(case.join(folder.path()).join("window.json")).unwrap();
    assert!(!stored.contains("SECRET") && !stored.contains("rpc.invalid"));
    assert!(!out.contains("rpc.invalid"), "{out}");
    fs::remove_dir_all(case).unwrap();
}

#[test]
fn a_read_that_fails_once_is_tried_again_and_one_that_keeps_failing_is_a_gap() {
    let case = scratch("failing");
    let node = node();
    node.failing.borrow_mut().extend([(12, 1), (15, 9)]);
    let node = Rc::new(node);
    let args = window_args(&case, "10", "20", "--parallel 3");
    let (result, _) = run(&node, &args);
    assert_eq!(result.unwrap().exit_code(), exit::INCOMPLETE);
    let (_, window) = only_window(&case);
    let gaps: Vec<_> = window.settled.gaps.iter().map(|g| (g.from, g.to)).collect();
    assert_eq!(gaps, [(15, 16)]);
    assert!(window.settled.gaps[0].why.contains("HTTP 502"));

    // The next run asks only for the missing block.
    node.failing.borrow_mut().clear();
    node.asked.borrow_mut().clear();
    let (result, out) = run(&node, &args);
    assert_eq!(result.unwrap().exit_code(), exit::OK, "{out}");
    assert_eq!(node.whole_blocks(), [15]);
    assert_eq!(only_window(&case).1.not_read(), 0);
    fs::remove_dir_all(case).unwrap();
}

#[test]
fn an_endpoint_that_stops_answering_ends_the_run() {
    let case = scratch("dead");
    let node = node();
    node.failing
        .borrow_mut()
        .extend((100..300).map(|s| (s, 99)));
    let node = Rc::new(node);
    let (result, _) = run(&node, &window_args(&case, "100", "300", ""));
    assert_eq!(result.unwrap().exit_code(), exit::INCOMPLETE);
    assert!(node.whole_blocks().len() < 15);
    let (_, window) = only_window(&case);
    assert_eq!(window.settled.read, 0);
    assert!(
        window
            .settled
            .gaps
            .iter()
            .any(|gap| gap.why.contains("stopped answering"))
    );
    fs::remove_dir_all(case).unwrap();
}

#[test]
fn a_run_stops_at_its_limit_and_the_next_carries_on() {
    let case = scratch("limit");
    let node = Rc::new(node());
    let args = window_args(&case, "100", "130", "--max-blocks 10");
    let (result, out) = run(&node, &args);
    assert_eq!(result.unwrap().exit_code(), exit::INCOMPLETE);
    assert!(out.contains("stopped at 10 blocks"), "{out}");
    assert!(out.contains("Run the same command again"), "{out}");
    let blocks = |case: &Path| only_window(case).0.block_numbers().unwrap().len();
    assert_eq!(blocks(&case), 10);
    run(&node, &args).0.unwrap();
    assert_eq!(blocks(&case), 20);
    let (result, out) = run(&node, &args);
    assert_eq!(result.unwrap().exit_code(), exit::OK, "{out}");
    // Twenty-seven blocks, each read once.
    let mut asked = node.whole_blocks();
    asked.sort_unstable();
    asked.dedup();
    assert_eq!((asked.len(), node.whole_blocks().len()), (27, 27));
    fs::remove_dir_all(case).unwrap();
}

#[test]
fn a_block_whose_files_no_longer_agree_is_read_again() {
    let case = scratch("mend");
    let node = Rc::new(node());
    let args = window_args(&case, "10", "20", "");
    run(&node, &args).0.unwrap();
    let (folder, before) = only_window(&case);
    let table = case.join(folder.path()).join("blocks/12.csv");
    let text = fs::read_to_string(&table).unwrap();
    fs::write(&table, text.replace("payee", "other")).unwrap();
    let mut out = Vec::new();
    assert_eq!(case_show(&case, &mut out).unwrap(), exit::MISMATCH);
    node.asked.borrow_mut().clear();
    run(&node, &args).0.unwrap();
    assert_eq!(node.whole_blocks(), [12]);
    assert_eq!(fs::read_to_string(&table).unwrap(), text);
    assert_eq!(only_window(&case).1, before);
    out.clear();
    assert_eq!(case_show(&case, &mut out).unwrap(), exit::OK);
    let out = String::from_utf8(out).unwrap();
    assert!(
        out.contains("9 blocks read, 1 slots proved empty, 0 not read"),
        "{out}"
    );
    fs::remove_dir_all(case).unwrap();
}

#[test]
fn a_window_past_the_chains_head_is_open_at_its_end() {
    let case = scratch("head");
    let node = Rc::new(node());
    let (result, out) = run(&node, &window_args(&case, "1998", "2005", ""));
    assert_eq!(result.unwrap().exit_code(), exit::INCOMPLETE);
    assert!(out.contains("no finalized block at 2005"), "{out}");
    let (_, window) = only_window(&case);
    assert_eq!(window.settled.read, 3);
    let gap = &window.settled.gaps[0];
    assert_eq!((gap.from, gap.to), (2001, 2005));

    let late = window_args(&case, "1998", &rfc3339(START + 900), "");
    match run(&node, &late).0 {
        Err(FetchError::Usage(why)) => assert!(why.contains("try again later"), "{why}"),
        other => panic!("expected a refusal, got {other:?}"),
    }
    fs::remove_dir_all(case).unwrap();
}

#[test]
fn window_arguments_are_checked() {
    let ok = "fetch --chain solana --rpc x";
    match parse(&format!("{ok} --from 5 --to 2026-12-18T21:21:33+01:00")) {
        Ok(Command::Fetch(args)) => match args.what {
            What::Window(window) => {
                assert_eq!(window.from, Moment::Slot(5));
                assert_eq!(window.to, Moment::Time(1_797_625_293));
                assert_eq!((window.max_blocks, window.parallel), (1000, 4));
            }
            other => panic!("not a window: {other:?}"),
        },
        other => panic!("not a fetch: {other:?}"),
    }
    for (rest, why) in [
        ("--from 5", "both"),
        ("--from 5 --to yesterday", "takes a slot, or a time"),
        ("--from 5 --to 2026-12-18", "takes a slot, or a time"),
        ("--from 5 --to 9 someone", "everyone"),
        ("--from 5 --to 9 --limit 3", "for an address"),
        ("--from 5 --to 9 --finality confirmed", "finalized"),
        ("--from 5 --to 9 --parallel 99", "1 to 16"),
        ("someone --max-blocks 3", "for a window"),
        ("", "or a window"),
    ] {
        let error = parse(&format!("{ok} {rest}")).unwrap_err();
        assert!(error.contains(why), "{rest:?}: {error}");
    }
    let node = Rc::new(node());
    for (from, to) in [("20", "10"), ("10", "10"), ("1", "600000")] {
        let args = window_args(&scratch("never"), from, to, "");
        assert!(matches!(run(&node, &args).0, Err(FetchError::Usage(_))));
    }
}
