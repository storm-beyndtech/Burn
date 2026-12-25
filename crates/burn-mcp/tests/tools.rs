//! BW-10-03: what the tools read, fetch, work out and propose, and that none of them can write an
//! observed record of its own.

mod common;

use std::fs;

use burn_core::receipt::{Json, parse};
use burn_mcp::budget::Capabilities;
use burn_mcp::tools::{Group, TOOLS, definitions};
use burn_mcp::{RunResult, Server};
use common::*;

#[test]
fn reads_what_the_case_holds() {
    let mut server = server(&case("read"));
    let (ok, overview) = call(&mut server, "case_overview", "{}");
    assert!(ok);
    assert_eq!(at(&overview, &["receipts"]), &number(6));
    assert_eq!(at(&overview, &["notes"]), &number(1));
    assert_eq!(at(&overview, &["skipped"]), &number(0));
    assert_eq!(
        at(&overview, &["first_transfer"]),
        &string("2026-12-18T20:21:33Z")
    );

    let (_, all) = call(&mut server, "case_transfers", "{}");
    let (_, paid) = call(
        &mut server,
        "case_transfers",
        &format!(r#"{{"address":"{PAID}","limit":1}}"#),
    );
    assert_eq!(at(&all, &["total"]), at(&overview, &["transfers"]));
    let first = at(&paid, &["transfers", "0"]);
    assert_eq!(at(first, &["to"]), &string(PAID));
    assert_eq!(at(first, &["amount"]), &string("754475"));
    assert_eq!(at(first, &["receipt"]), &string(RECEIPT));
    let (_, none) = call(
        &mut server,
        "case_transfers",
        r#"{"from_time":"2026-12-18T20:21:33.001Z"}"#,
    );
    assert_eq!(at(&none, &["total"]), &number(0));

    let (_, page) = call(&mut server, "case_receipts", r#"{"limit":4}"#);
    assert_eq!(items(at(&page, &["receipts"])).len(), 4);
    assert_eq!(at(&page, &["next_offset"]), &number(4));
    let (_, rest) = call(&mut server, "case_receipts", r#"{"limit":4,"offset":4}"#);
    assert_eq!(items(at(&rest, &["receipts"])).len(), 2);
    assert_eq!(at(&rest, &["next_offset"]), &Json::Null);
}

#[test]
fn a_receipt_comes_back_as_it_arrived_in_parts() {
    let case = case("receipt");
    let mut server = server(&case);
    let mut whole = String::new();
    let mut offset = Json::Number("0".into());
    while offset != Json::Null {
        let arguments = format!(
            r#"{{"digest":"{RECEIPT}","offset":{}}}"#,
            offset.to_canonical()
        );
        let (ok, part) = call(&mut server, "case_receipt", &arguments);
        assert!(ok);
        let Json::String(text) = at(&part, &["response", "untrusted_text"]) else {
            panic!("no response")
        };
        whole.push_str(text);
        offset = at(&part, &["next_offset"]).clone();
    }
    let hex = RECEIPT.trim_start_matches("sha256:");
    let file = fs::read(case.join(format!("receipts/{hex}.response.json"))).unwrap();
    assert_eq!(whole.as_bytes(), file);
}

#[test]
fn a_changed_receipt_is_pointed_out_and_supports_nothing() {
    let case = case("changed");
    let hex = RECEIPT.trim_start_matches("sha256:");
    fs::write(case.join(format!("receipts/{hex}.response.json")), "{}").unwrap();
    let mut server = server(&case);
    let (_, page) = call(&mut server, "case_receipts", "{}");
    let changed: Vec<_> = items(at(&page, &["receipts"]))
        .iter()
        .filter(|r| at(r, &["matches_its_files"]) == &Json::Bool(false))
        .collect();
    assert_eq!(changed.len(), 1);
    assert_eq!(at(changed[0], &["digest"]), &string(RECEIPT));
    let (ok, _) = call(
        &mut server,
        "propose_finding",
        &format!(
            r#"{{"tier":"derived","statement":"S","confidence":0.6,"receipts":["{RECEIPT}"]}}"#
        ),
    );
    assert!(!ok);
    assert!(!case.join("proposals").exists() || files(&case.join("proposals")).is_empty());
}

#[test]
fn a_note_is_read_only_from_inside_the_case() {
    let case = case("notes");
    fs::write(case.with_extension("md"), "outside").unwrap();
    fs::create_dir_all(case.join(".hidden")).unwrap();
    fs::write(case.join(".hidden/secret.md"), "hidden").unwrap();
    let outside = case.with_extension("md");
    let mut server = server(&case);
    let (ok, note) = call(&mut server, "case_note", r#"{"path":"notes/lead.md"}"#);
    assert!(ok);
    assert_eq!(
        at(&note, &["note", "untrusted_text"]),
        &string("# Lead\n\nA note.\n")
    );
    let name = outside.file_name().unwrap().to_str().unwrap();
    for path in [
        format!("../{name}"),
        format!("notes/../../{name}"),
        outside.display().to_string(),
        ".hidden/secret.md".into(),
        "notes\\lead.md".into(),
        "receipts".into(),
    ] {
        let arguments = Json::Object([("path".to_string(), Json::String(path))].into());
        let (ok, value) = call(&mut server, "case_note", &arguments.to_canonical());
        assert!(!ok, "{}", value.to_canonical());
    }
    fs::remove_file(outside).unwrap();
}

#[test]
fn a_fetch_saves_what_the_chain_said() {
    let case = scratch("fetch");
    let mut server = server(&case);
    let (ok, tx) = call(
        &mut server,
        "chain_transaction",
        &format!(r#"{{"signature":"{SOL_TRANSFER}"}}"#),
    );
    assert!(ok, "{}", tx.to_canonical());
    assert_eq!(at(&tx, &["succeeded"]), &Json::Bool(true));
    assert_eq!(at(&tx, &["transfers", "0", "amount"]), &string("7025"));
    assert!(case.join(format!("transfers/{SOL_TRANSFER}.csv")).exists());

    let (ok, failed) = call(
        &mut server,
        "chain_transaction",
        &format!(r#"{{"signature":"{FAILED}"}}"#),
    );
    assert!(ok);
    assert_eq!(at(&failed, &["succeeded"]), &Json::Bool(false));
    // What the chain says went wrong is the chain's text, not the server's.
    at(&failed, &["error", "untrusted_text"]);
    assert!(!case.join(format!("transfers/{FAILED}.csv")).exists());

    let (_, overview) = call(&mut server, "case_overview", "{}");
    assert_eq!(at(&overview, &["receipts"]), &number(2));
}

#[test]
fn a_call_reports_what_it_touched() {
    let mut server = server(&scratch("report"));
    let tool = burn_mcp::tools::find("chain_transaction").unwrap();
    let arguments = parse(format!(r#"{{"signature":"{SOL_TRANSFER}"}}"#).as_bytes()).unwrap();
    let report = wait(server.call(tool, arguments));
    assert_eq!(report.result, RunResult::Ok);
    // The genesis hash, then the transaction.
    assert_eq!(report.requests, 2);
    assert_eq!(report.receipts.len(), 1);
    assert_eq!(report.reason, None);
    assert!(report.start <= report.end);
}

#[test]
fn a_read_from_the_cache_says_so() {
    let mut config = config(&scratch("cached"));
    config.cache = Some(scratch("cached-receipts"));
    let mut server = Server::new(config, Some(recorded()));
    let tool = burn_mcp::tools::find("chain_transaction").unwrap();
    let arguments = parse(format!(r#"{{"signature":"{SOL_TRANSFER}"}}"#).as_bytes()).unwrap();
    assert_eq!(
        wait(server.call(tool, arguments.clone())).result,
        RunResult::Ok
    );
    let again = wait(server.call(tool, arguments));
    assert_eq!((again.result, again.requests), (RunResult::Cached, 0));
}

#[test]
fn a_silent_endpoint_is_a_gap_and_a_slow_one_times_out() {
    struct Down;
    impl burn_chain_solana::Transport for Down {
        async fn post(&self, _: &[u8]) -> Result<Vec<u8>, String> {
            Err("connection refused".into())
        }
    }
    struct Slow;
    impl burn_chain_solana::Transport for Slow {
        async fn post(&self, _: &[u8]) -> Result<Vec<u8>, String> {
            std::future::pending().await
        }
    }
    let arguments = parse(format!(r#"{{"address":"{PING}"}}"#).as_bytes()).unwrap();
    let tool = burn_mcp::tools::find("chain_account").unwrap();
    let mut down = Server::new(config(&scratch("down")), Some(Down));
    let report = wait(down.call(tool, arguments.clone()));
    assert_eq!(report.result, RunResult::Error);
    assert_eq!(
        at(&report.value, &["error", "detail", "untrusted_text"]),
        &string("connection refused")
    );
    let mut config = config(&scratch("slow"));
    config.deadline = std::time::Duration::from_millis(20);
    let mut slow = Server::new(config, Some(Slow));
    assert_eq!(wait(slow.call(tool, arguments)).result, RunResult::Timeout);
}

const HEADER: &str = "signature,block_time,from_address,to_address,lamports,token_address,units,kind,fee_payer,receipt,instruction,network";

/// A case where one wallet pays two others, and dust and self-transfers don't count.
fn funded(name: &str) -> std::path::PathBuf {
    let case = case(name);
    let row = |time: &str, from: &str, to: &str, lamports: &str| {
        format!(
            "{SOL_TRANSFER},{time},{from},{to},{lamports},,,transfer,{from},{RECEIPT},2,mainnet-beta"
        )
    };
    let rows = [
        HEADER.to_string(),
        row("2026-12-19T00:00:00Z", PAYER, PING, "5"),
        row("2026-12-17T00:00:00Z", PAYER, PING, "7"),
        row("", PAYER, PING, "11"),
        row("2026-12-16T00:00:00Z", PAID, PING, "0"),
        row("2026-12-16T00:00:00Z", PING, PING, "9"),
        "a,row,that,is,not,a,transfer".into(),
    ];
    fs::write(case.join("transfers/more.csv"), rows.join("\n")).unwrap();
    case
}

#[test]
fn finds_who_paid_an_address() {
    let mut server = server(&funded("funders"));
    let (ok, all) = call(
        &mut server,
        "analyse_funders",
        &format!(r#"{{"address":"{PING}"}}"#),
    );
    assert!(ok);
    assert_eq!(at(&all, &["tier"]), &string("derived"));
    let senders = items(at(&all, &["senders"]));
    assert_eq!(senders.len(), 1);
    assert_eq!(at(&senders[0], &["from"]), &string(PAYER));
    assert_eq!(at(&senders[0], &["lamports"]), &string("23"));
    assert_eq!(
        at(&senders[0], &["first_time"]),
        &string("2026-12-17T00:00:00Z")
    );
    assert_eq!(at(&all, &["undated_transfers"]), &number(1));
    let (_, early) = call(
        &mut server,
        "analyse_funders",
        &format!(r#"{{"address":"{PING}","before":"2026-12-18T00:00:00Z"}}"#),
    );
    assert_eq!(at(&early, &["senders", "0", "lamports"]), &string("7"));
    let (_, overview) = call(&mut server, "case_overview", "{}");
    assert_eq!(at(&overview, &["skipped"]), &number(1));
}

#[test]
fn finds_who_paid_several_addresses() {
    let mut server = server(&funded("common"));
    let (ok, shared) = call(
        &mut server,
        "analyse_common_funders",
        &format!(r#"{{"addresses":["{PING}","{PAID}"]}}"#),
    );
    assert!(ok);
    let funders = items(at(&shared, &["shared_funders"]));
    assert_eq!(funders.len(), 1);
    assert_eq!(at(&funders[0], &["from"]), &string(PAYER));
    assert_eq!(items(at(&funders[0], &["paid"])).len(), 2);
    assert_eq!(at(&funders[0], &["likely_service"]), &Json::Bool(false));
}

#[test]
fn a_finding_lands_as_a_proposal() {
    let case = case("propose");
    let mut server = server(&case);
    let arguments = format!(
        r#"{{"tier":"hypothesis","statement":"One wallet pays the other.","receipts":["{RECEIPT}"],"subjects":["{PAYER}"],"confidence":0.35}}"#
    );
    let (ok, first) = call(&mut server, "propose_finding", &arguments);
    assert!(ok);
    assert_eq!(at(&first, &["proposal"]), &string("PRP-test-001"));
    let (_, second) = call(&mut server, "propose_finding", &arguments);
    assert_eq!(at(&second, &["proposal"]), &string("PRP-test-002"));
    let file = parse(&fs::read(case.join("proposals/PRP-test-001.json")).unwrap()).unwrap();
    assert_eq!(at(&file, &["tier"]), &string("hypothesis"));
    assert_eq!(at(&file, &["confidence"]), &Json::Number("0.35".into()));
    assert_eq!(at(&file, &["run"]), &string("run-test"));
    assert_eq!(at(&file, &["receipts", "0"]), &string(RECEIPT));
    // A person's decision isn't another proposal.
    fs::write(case.join("proposals/PRP-test-001.review.json"), "{}").unwrap();
    let (_, overview) = call(&mut server, "case_overview", "{}");
    assert_eq!(at(&overview, &["proposals"]), &number(2));
    for confidence in ["1.1", "-0.1", "0.12345", "\"high\"", "null"] {
        let (ok, _) = call(
            &mut server,
            "propose_finding",
            &format!(
                r#"{{"tier":"derived","statement":"S","receipts":["{RECEIPT}"],"confidence":{confidence}}}"#
            ),
        );
        assert!(!ok, "{confidence}");
    }
}

/// The acceptance rule of ADR-026: whatever an agent asks for, nothing in the case becomes
/// observed except through a chain read.
#[test]
fn no_tool_can_create_an_observed_record() {
    let case = case("observed");
    let before = files(&case);
    let mut server = server(&case);
    for tier in ["observed", "Observed", "OBSERVED", "derived ", "", "fact"] {
        let (ok, value) = call(
            &mut server,
            "propose_finding",
            &format!(
                r#"{{"tier":"{tier}","statement":"S","confidence":0.6,"receipts":["{RECEIPT}"]}}"#
            ),
        );
        assert!(!ok, "{tier}");
        assert_eq!(at(&value, &["error", "kind"]), &string("invalid_arguments"));
    }
    let mut after = files(&case);
    after.remove("agent-runs.jsonl");
    assert_eq!(after, before);
    // A smuggled field is refused with the call.
    let (ok, _) = call(
        &mut server,
        "propose_finding",
        &format!(
            r#"{{"tier":"derived","statement":"S","confidence":0.6,"receipts":["{RECEIPT}"],"level":"observed"}}"#
        ),
    );
    assert!(!ok);
    // So is a finding on a receipt the case doesn't hold.
    let absent = format!("sha256:{}", "0f".repeat(32));
    for receipts in ["[]".to_string(), format!(r#"["{absent}"]"#)] {
        let (ok, _) = call(
            &mut server,
            "propose_finding",
            &format!(
                r#"{{"tier":"derived","statement":"S","confidence":0.6,"receipts":{receipts}}}"#
            ),
        );
        assert!(!ok);
    }

    // Now every tool, with arguments it accepts.
    for tool in &TOOLS {
        let arguments = match tool.name {
            "case_receipt" => format!(r#"{{"digest":"{RECEIPT}"}}"#),
            "case_note" => r#"{"path":"notes/lead.md"}"#.into(),
            "chain_transaction" => format!(r#"{{"signature":"{FAILED}"}}"#),
            "chain_history" => format!(r#"{{"address":"{PING}","limit":3}}"#),
            "chain_account" | "analyse_funders" => format!(r#"{{"address":"{PING}"}}"#),
            "analyse_common_funders" => format!(r#"{{"addresses":["{PING}","{PAID}"]}}"#),
            "propose_finding" => {
                format!(
                    r#"{{"tier":"derived","statement":"S","confidence":0.6,"receipts":["{RECEIPT}"]}}"#
                )
            }
            _ => "{}".into(),
        };
        let was = files(&case);
        call(&mut server, tool.name, &arguments);
        let now = files(&case);
        for (path, bytes) in &was {
            if path == "agent-runs.jsonl" {
                assert!(now[path].starts_with(bytes), "the log is only added to");
                continue;
            }
            assert_eq!(now.get(path), Some(bytes), "{} changed {path}", tool.name);
        }
        for path in now
            .keys()
            .filter(|path| !was.contains_key(*path) && *path != "agent-runs.jsonl")
        {
            let place = path.split('/').next().unwrap();
            let allowed: &[&str] = match tool.group {
                Group::Read | Group::Analyse => &[],
                Group::Fetch => &["receipts", "transfers"],
                Group::Propose => &["proposals"],
            };
            assert!(allowed.contains(&place), "{} wrote {path}", tool.name);
        }
    }
}

#[test]
fn every_tool_describes_its_arguments() {
    let definitions = definitions(&Capabilities::default());
    let tools = items(&definitions);
    assert_eq!(tools.len(), TOOLS.len());
    for tool in tools {
        let Json::Object(properties) = at(tool, &["inputSchema", "properties"]) else {
            panic!("no properties")
        };
        for schema in properties.values() {
            at(schema, &["type"]);
        }
        for name in items(at(tool, &["inputSchema", "required"])) {
            let Json::String(name) = name else { panic!() };
            assert!(properties.contains_key(name));
        }
    }
}
