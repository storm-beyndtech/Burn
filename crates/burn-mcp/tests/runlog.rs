//! BW-10-05: every call leaves one line of `agent-runs.jsonl`. The log written here is checked in,
//! and `packages/case-model` reads it with the schema the app uses. Set `BURN_UPDATE_LOG=1` to
//! write it again.

mod common;

use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};

use burn_core::receipt::{Json, parse};
use burn_mcp::runlog::{FILE, KEPT};
use burn_mcp::{Server, clock};
use common::*;

/// A clock that moves 250 ms each time it's read, so the checked-in log is always the same.
fn steady() -> String {
    static READS: AtomicU64 = AtomicU64::new(0);
    clock::rfc3339(1_798_200_000_000 + READS.fetch_add(1, Ordering::Relaxed) * 250)
}

fn lines(case: &std::path::Path) -> Vec<Json> {
    fs::read_to_string(case.join(FILE))
        .unwrap()
        .lines()
        .map(|line| parse(line.as_bytes()).unwrap())
        .collect()
}

#[test]
fn every_kind_of_call_is_a_line() {
    let case = case("log");
    let mut config = config(&case);
    config.clock = steady;
    config.cache = Some(scratch("log-receipts"));
    config.limits.requests = 3;
    config
        .capabilities
        .switch_off(burn_mcp::tools::Group::Analyse);
    let mut server = Server::new(config, Some(recorded()));
    let transfer = format!(r#"{{"signature":"{SOL_TRANSFER}"}}"#);
    for (tool, arguments) in [
        ("case_overview", "{}".to_string()),
        ("chain_transaction", transfer.clone()),
        ("chain_transaction", transfer),
        // An address with no recording: the endpoint's error.
        ("chain_account", format!(r#"{{"address":"{PAYER}"}}"#)),
        ("chain_account", format!(r#"{{"address":"{PING}"}}"#)),
        ("analyse_funders", format!(r#"{{"address":"{PAID}"}}"#)),
        ("case_receipt", format!(r#"{{"digest":"{RECEIPT}"}}"#)),
        (
            "propose_finding",
            format!(
                r#"{{"tier":"derived","statement":"One wallet pays the other.","confidence":0.6,"receipts":["{RECEIPT}"]}}"#
            ),
        ),
    ] {
        call(&mut server, tool, &arguments);
    }
    let log = lines(&case);
    let results: Vec<_> = log.iter().map(|l| at(l, &["result"]).clone()).collect();
    assert_eq!(
        results,
        [
            "ok", "ok", "cached", "error", "refused", "refused", "ok", "ok"
        ]
        .map(string)
    );
    let credits: Vec<_> = log
        .iter()
        .map(|l| at(l, &["cost", "credits"]).clone())
        .collect();
    assert_eq!(credits, [0, 2, 0, 1, 0, 0, 0, 0].map(number));
    assert_eq!(at(&log[0], &["id"]), &string("call-test-0001"));
    assert_eq!(at(&log[7], &["producedIds", "0"]), &string("PRP-test-001"));
    assert_eq!(at(&log[7], &["receipts", "0"]), &string(RECEIPT));
    at(&log[4], &["reason"]);

    let golden = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/run-log");
    for file in [FILE, "proposals/PRP-test-001.json"] {
        let written = fs::read_to_string(case.join(file)).unwrap();
        if std::env::var_os("BURN_UPDATE_LOG").is_some() {
            fs::create_dir_all(golden.join("proposals")).unwrap();
            fs::write(golden.join(file), &written).unwrap();
        }
        assert_eq!(fs::read_to_string(golden.join(file)).unwrap(), written);
    }
}

#[test]
fn a_long_answer_keeps_its_start() {
    let case = case("long");
    let note = "word ".repeat(3_000);
    fs::write(case.join("notes/long.md"), &note).unwrap();
    let mut server = server(&case);
    let (ok, whole) = call(&mut server, "case_note", r#"{"path":"notes/long.md"}"#);
    assert!(ok);
    let log = lines(&case);
    let Json::String(response) = at(&log[0], &["response"]) else {
        panic!("no response")
    };
    let response = parse(response.as_bytes()).unwrap();
    let whole = whole.to_canonical();
    assert_eq!(
        at(&response, &["cut_from_characters"]),
        &number(whole.len())
    );
    assert_eq!(at(&response, &["starts"]), &string(&whole[..KEPT]));
}

#[test]
fn a_line_cut_short_doesnt_spoil_the_next() {
    let case = case("cut");
    fs::write(case.join(FILE), r#"{"id":"call-"#).unwrap();
    call(&mut server(&case), "case_overview", "{}");
    let log = fs::read_to_string(case.join(FILE)).unwrap();
    let lines: Vec<_> = log.lines().collect();
    assert_eq!(lines.len(), 2);
    assert_eq!(lines[0], r#"{"id":"call-"#);
    assert!(parse(lines[1].as_bytes()).is_ok());
}

#[test]
fn an_answer_that_cant_be_recorded_is_held_back() {
    let case = case("unwritable");
    // A folder where the log should be.
    fs::create_dir_all(case.join(FILE)).unwrap();
    let mut server = server(&case);
    assert!(server.log().check().is_err());
    let (ok, value) = call(&mut server, "case_overview", "{}");
    assert!(!ok);
    let Json::Object(fields) = &value else {
        panic!()
    };
    assert_eq!(fields.keys().collect::<Vec<_>>(), ["error"]);
}
