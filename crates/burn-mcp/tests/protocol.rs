//! BW-10-03: the MCP messages, both the current revision and the ones that open with a handshake.

mod common;

use std::io::Write;
use std::process::{Command, Stdio};

use burn_core::receipt::{Json, parse};
use common::*;

fn error_code(answer: &Json) -> &Json {
    at(answer, &["error", "code"])
}

fn code(n: i32) -> Json {
    Json::Number(n.to_string())
}

#[test]
fn the_current_revision_needs_no_handshake() {
    let mut server = server(&case("modern"));
    let discover = format!(
        r#"{{"jsonrpc":"2.0","id":"d","method":"server/discover","params":{{{}}}}}"#,
        meta()
    );
    let answer = send(&mut server, &discover).unwrap();
    assert_eq!(at(&answer, &["id"]), &string("d"));
    assert_eq!(at(&answer, &["result", "resultType"]), &string("complete"));
    assert_eq!(
        at(&answer, &["result", "supportedVersions", "0"]),
        &string("2026-07-28")
    );
    let list = format!(
        r#"{{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{{{}}}}}"#,
        meta()
    );
    let answer = send(&mut server, &list).unwrap();
    assert_eq!(items(at(&answer, &["result", "tools"])).len(), 12);
    at(&answer, &["result", "ttlMs"]);
}

#[test]
fn an_earlier_client_opens_with_initialize() {
    let mut server = server(&case("legacy"));
    let list = r#"{"jsonrpc":"2.0","id":2,"method":"tools/list"}"#;
    // Nothing is served to a client that sent neither a version nor a handshake.
    assert_eq!(error_code(&send(&mut server, list).unwrap()), &code(-32602));
    for (asked, given) in [
        ("2025-06-18", "2025-06-18"),
        ("2025-11-25", "2025-11-25"),
        ("2024-11-05", "2025-11-25"),
    ] {
        let hello = format!(
            r#"{{"jsonrpc":"2.0","id":1,"method":"initialize","params":{{"protocolVersion":"{asked}","capabilities":{{}},"clientInfo":{{"name":"c","version":"1"}}}}}}"#
        );
        let answer = send(&mut server, &hello).unwrap();
        assert_eq!(at(&answer, &["result", "protocolVersion"]), &string(given));
    }
    let ready = r#"{"jsonrpc":"2.0","method":"notifications/initialized"}"#;
    assert_eq!(send(&mut server, ready), None);
    let answer = send(&mut server, list).unwrap();
    let Json::Object(result) = at(&answer, &["result"]) else {
        panic!("no result")
    };
    assert_eq!(result.keys().collect::<Vec<_>>(), ["tools"]);
}

#[test]
fn another_version_is_told_which_one_works() {
    let mut server = server(&case("version"));
    let message = r#"{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"1900-01-01","io.modelcontextprotocol/clientCapabilities":{}}}}"#;
    let answer = send(&mut server, message).unwrap();
    assert_eq!(error_code(&answer), &code(-32022));
    assert_eq!(
        at(&answer, &["error", "data", "supported", "0"]),
        &string("2026-07-28")
    );
}

#[test]
fn broken_messages_get_the_right_error() {
    let mut server = server(&case("broken"));
    let modern = |method: &str, extra: &str| {
        format!(
            r#"{{"jsonrpc":"2.0","id":1,"method":"{method}","params":{{{extra}{}}}}}"#,
            meta()
        )
    };
    for (message, expected) in [
        ("not json".to_string(), -32700),
        // The same key twice: readers disagree on which one counts, so neither does.
        (r#"{"id":1,"id":2,"method":"ping"}"#.to_string(), -32700),
        ("[]".to_string(), -32600),
        (
            r#"{"jsonrpc":"2.0","id":null,"method":"ping"}"#.to_string(),
            -32600,
        ),
        (r#"{"jsonrpc":"2.0","id":1}"#.to_string(), -32600),
        (
            r#"{"jsonrpc":"2.0","id":1,"method":"ping","params":[]}"#.to_string(),
            -32602,
        ),
        (modern("resources/list", ""), -32601),
        (modern("tools/call", ""), -32602),
        (modern("tools/call", r#""name":"write_observed","#), -32602),
    ] {
        let answer = send(&mut server, &message).unwrap();
        assert_eq!(error_code(&answer), &code(expected), "{message}");
    }
}

/// The binary itself: one answer a line, nothing else on stdout, and it ends when stdin closes.
#[test]
fn the_binary_speaks_over_stdio() {
    let case = case("stdio");
    let mut child = Command::new(env!("CARGO_BIN_EXE_burn-mcp"))
        .args(["--case", case.to_str().unwrap()])
        .env_remove("BURN_RPC_URL")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    let mut stdin = child.stdin.take().unwrap();
    let overview = format!(
        r#"{{"jsonrpc":"2.0","id":7,"method":"tools/call","params":{{"name":"case_overview",{}}}}}"#,
        meta()
    );
    let long = format!(r#"{{"id":8,"method":"{}"}}"#, "x".repeat(2 << 20));
    let fetch = format!(
        r#"{{"jsonrpc":"2.0","id":9,"method":"tools/call","params":{{"name":"chain_account","arguments":{{"address":"{PING}"}},{}}}}}"#,
        meta()
    );
    write!(stdin, "{overview}\n\n{long}\n{fetch}\n").unwrap();
    drop(stdin);
    let output = child.wait_with_output().unwrap();
    assert!(output.status.success());
    assert_eq!(output.stderr, b"");
    let answers: Vec<_> = String::from_utf8(output.stdout)
        .unwrap()
        .lines()
        .map(|line| parse(line.as_bytes()).unwrap())
        .collect();
    assert_eq!(answers.len(), 3);
    assert_eq!(
        at(&answers[0], &["result", "structuredContent", "receipts"]),
        &number(6)
    );
    assert_eq!(error_code(&answers[1]), &code(-32600));
    assert_eq!(
        at(
            &answers[2],
            &["result", "structuredContent", "error", "kind"]
        ),
        &string("refused")
    );
}
