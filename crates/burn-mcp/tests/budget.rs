//! BW-10-04: a run stops at its limits, says why, and has only the groups of tools it was given.

mod common;

use std::cell::Cell;
use std::rc::Rc;

use burn_chain_solana::{Recorded, Transport};
use burn_core::receipt::{Json, parse};
use burn_mcp::budget::Limits;
use burn_mcp::tools::{Group, TOOLS, find};
use burn_mcp::{RunResult, Server};
use common::*;

/// Counts what really reaches the endpoint, whatever the server says.
struct Watched(Recorded, Rc<Cell<u64>>);

impl Transport for Watched {
    async fn post(&self, body: &[u8]) -> Result<Vec<u8>, String> {
        self.1.set(self.1.get() + 1);
        self.0.post(body).await
    }
}

fn limited(name: &str, limits: Limits) -> (Server<Watched>, Rc<Cell<u64>>) {
    let reached = Rc::new(Cell::new(0));
    let mut config = config(&scratch(name));
    config.limits = limits;
    let transport = Watched(recorded(), reached.clone());
    (Server::new(config, Some(transport)), reached)
}

fn arguments(name: &str, value: &str) -> Json {
    parse(format!(r#"{{"{name}":"{value}"}}"#).as_bytes()).unwrap()
}

#[test]
fn a_run_stops_at_its_requests_and_says_why() {
    let (mut server, reached) = limited(
        "requests",
        Limits {
            requests: 2,
            ..Limits::default()
        },
    );
    // The genesis hash and the transaction.
    let tool = find("chain_transaction").unwrap();
    let first = wait(server.call(tool, arguments("signature", SOL_TRANSFER)));
    assert_eq!((first.result, first.requests), (RunResult::Ok, 2));
    for _ in 0..3 {
        let next = wait(server.call(tool, arguments("signature", FAILED)));
        assert_eq!((next.result, next.requests), (RunResult::Refused, 0));
        assert_eq!(
            next.reason.as_deref(),
            Some("The run's budget of 2 requests is spent.")
        );
    }
    assert_eq!(reached.get(), 2);
    // What needs no request still works.
    let (ok, overview) = call(&mut server, "case_overview", "{}");
    assert!(ok);
    assert_eq!(at(&overview, &["requests_left"]), &number(0));
}

#[test]
fn a_run_stops_before_it_passes_its_credits() {
    let (mut server, reached) = limited(
        "credits",
        Limits {
            requests: 200,
            credits: Some(25),
            credits_per_request: 10,
        },
    );
    let account = find("chain_account").unwrap();
    let first = wait(server.call(account, arguments("address", PING)));
    assert_eq!((first.requests, first.credits), (2, 20));
    let next = wait(server.call(account, arguments("address", PING)));
    assert_eq!(next.result, RunResult::Refused);
    assert_eq!(
        next.reason.as_deref(),
        Some("The run's budget of 25 credits is spent.")
    );
    assert_eq!(reached.get(), 2);
}

#[test]
fn a_spent_run_can_still_read_the_cache() {
    let mut config = config(&scratch("spent"));
    config.cache = Some(scratch("spent-receipts"));
    config.limits.requests = 2;
    let mut server = Server::new(config, Some(recorded()));
    let tool = find("chain_transaction").unwrap();
    for expected in [RunResult::Ok, RunResult::Cached] {
        let report = wait(server.call(tool, arguments("signature", SOL_TRANSFER)));
        assert_eq!(report.result, expected);
    }
}

#[test]
fn a_group_switched_off_isnt_listed_and_is_refused() {
    for group in Group::ALL {
        let case = case(&format!("off-{}", group.as_str()));
        let mut config = config(&case);
        config.capabilities.switch_off(group);
        let mut server = Server::new(config, Some(recorded()));
        let list = format!(
            r#"{{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{{{}}}}}"#,
            meta()
        );
        let answer = send(&mut server, &list).unwrap();
        let listed: Vec<_> = items(at(&answer, &["result", "tools"]))
            .iter()
            .map(|tool| at(tool, &["name"]).clone())
            .collect();
        for tool in &TOOLS {
            assert_eq!(listed.contains(&string(tool.name)), tool.group != group);
            if tool.group == group {
                let before = files(&case.join("receipts"));
                let (ok, value) = call(&mut server, tool.name, "{}");
                assert!(!ok);
                assert_eq!(at(&value, &["error", "kind"]), &string("refused"));
                assert_eq!(files(&case.join("receipts")), before);
            }
        }
    }
}
