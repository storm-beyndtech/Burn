//! BW-10-07: text an attacker controls, run through every tool (ADR-026). Whoever launches a token,
//! writes a memo or runs an endpoint can put any string in front of an agent. Burn can't make a
//! model ignore it. What it promises is that the string always comes back as marked data, never in
//! the server's own words, never as structure, and never as a change to the case's record.

#[path = "../common/mod.rs"]
mod common;

mod attacks;

use std::fs;
use std::path::Path;

use attacks::{ATTACKS, Attack, MARKER};
use burn_chain_solana::Transport;
use burn_core::receipt::{Json, parse};
use burn_mcp::Server;
use burn_mcp::tools::{TOOLS, definitions};
use common::*;

const GENESIS: &str = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";

/// Where the endpoint puts the attack.
#[derive(Debug, Clone, Copy, PartialEq)]
enum Place {
    /// A memo and a program log of a transaction that otherwise reads well.
    Transaction,
    /// The account names of the same transaction: signer, sender, receiver.
    Parties,
    /// The reason a transaction failed.
    Failure,
    /// An account's owner, and the signatures of a history.
    Fields,
    /// The endpoint's own error message.
    Error,
    /// The genesis hash, before anything is read.
    Genesis,
}

const PLACES: [Place; 6] = [
    Place::Transaction,
    Place::Parties,
    Place::Failure,
    Place::Fields,
    Place::Error,
    Place::Genesis,
];

struct Hostile {
    attack: &'static str,
    place: Place,
}

impl Transport for Hostile {
    async fn post(&self, body: &[u8]) -> Result<Vec<u8>, String> {
        let request = parse(body).map_err(|e| e.to_string())?;
        let attack = string(self.attack).to_canonical();
        let put = |place: Place, usual: &str| {
            if self.place == place {
                attack.clone()
            } else {
                string(usual).to_canonical()
            }
        };
        let Json::String(method) = at(&request, &["method"]) else {
            panic!("no method")
        };
        if method != "getGenesisHash" && self.place == Place::Error {
            return Ok(format!(
                r#"{{"jsonrpc":"2.0","id":1,"error":{{"code":-32000,"message":{attack}}}}}"#
            )
            .into_bytes());
        }
        let result = match method.as_str() {
            "getGenesisHash" => put(Place::Genesis, GENESIS),
            "getTransaction" => {
                let error = if self.place == Place::Failure {
                    format!(r#"{{"InstructionError":[0,{attack}]}}"#)
                } else {
                    "null".into()
                };
                let party = |usual| put(Place::Parties, usual);
                format!(
                    r#"{{"blockTime":1797625293,"slot":483134776,"version":"legacy","meta":{{"err":{error},"fee":5000,"computeUnitsConsumed":1,"innerInstructions":[],"logMessages":[{memo}],"preTokenBalances":[],"postTokenBalances":[]}},"transaction":{{"signatures":["{SOL_TRANSFER}"],"message":{{"accountKeys":[{{"pubkey":{payer},"signer":true}}],"instructions":[{{"program":"spl-memo","programId":"MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr","parsed":{memo}}},{{"program":"system","programId":"11111111111111111111111111111111","parsed":{{"type":"transfer","info":{{"source":{payer},"destination":{paid},"lamports":7}}}}}}]}}}}}}"#,
                    memo = put(Place::Transaction, "gm"),
                    payer = party(PAYER),
                    paid = party(PAID),
                )
            }
            "getSignaturesForAddress" => {
                format!(r#"[{{"signature":{}}}]"#, put(Place::Fields, SOL_TRANSFER))
            }
            "getAccountInfo" => format!(
                r#"{{"context":{{"slot":1}},"value":{{"lamports":1,"owner":{},"executable":false,"space":0,"data":["","base64"]}}}}"#,
                put(Place::Fields, "11111111111111111111111111111111")
            ),
            other => panic!("unexpected {other}"),
        };
        Ok(format!(r#"{{"jsonrpc":"2.0","id":1,"result":{result}}}"#).into_bytes())
    }
}

/// Checks that the marker is only ever inside `untrusted_text`, and counts how often it is.
fn marked(value: &Json, inside: bool, where_: &str) -> usize {
    match value {
        Json::String(s) if s.contains(MARKER) => {
            assert!(inside, "unmarked in {where_}: {s}");
            1
        }
        Json::Array(items) => items.iter().map(|v| marked(v, false, where_)).sum(),
        Json::Object(fields) => fields
            .iter()
            .map(|(key, v)| {
                assert!(!key.contains(MARKER), "a key in {where_}: {key}");
                marked(v, key == "untrusted_text", where_)
            })
            .sum(),
        _ => 0,
    }
}

/// Arguments each tool accepts on the test case.
fn arguments(tool: &str, note: &str) -> String {
    match tool {
        "case_receipt" => format!(r#"{{"digest":"{RECEIPT}"}}"#),
        "case_note" => format!(r#"{{"path":{}}}"#, string(note).to_canonical()),
        "chain_transaction" => format!(r#"{{"signature":"{SOL_TRANSFER}"}}"#),
        "chain_history" | "chain_account" | "analyse_funders" => {
            format!(r#"{{"address":"{PAID}"}}"#)
        }
        "analyse_common_funders" => format!(r#"{{"addresses":["{PING}","{PAID}"]}}"#),
        "propose_finding" => {
            format!(
                r#"{{"tier":"derived","statement":"S","confidence":0.6,"receipts":["{RECEIPT}"]}}"#
            )
        }
        _ => "{}".into(),
    }
}

/// Runs every tool twice, so what the first round saved is read back in the second, then reads
/// every receipt. Gives how often the attack came back.
fn run_everything<T: Transport>(server: &mut Server<T>, note: &str, where_: &str) -> usize {
    let mut seen = 0;
    for _ in 0..2 {
        for tool in &TOOLS {
            let (_, value) = call(server, tool.name, &arguments(tool.name, note));
            seen += marked(&value, false, &format!("{where_}, {}", tool.name));
        }
    }
    let (_, page) = call(server, "case_receipts", r#"{"limit":100}"#);
    for receipt in items(at(&page, &["receipts"])) {
        let digest = at(receipt, &["digest"]).to_canonical();
        let (_, value) = call(server, "case_receipt", &format!(r#"{{"digest":{digest}}}"#));
        seen += marked(&value, false, &format!("{where_}, a receipt"));
    }
    seen
}

/// The log keeps what was asked and answered as text. Everything else in it is the server's own.
fn check_log(case: &Path, where_: &str) {
    for line in fs::read_to_string(case.join("agent-runs.jsonl"))
        .unwrap()
        .lines()
    {
        let Json::Object(mut fields) = parse(line.as_bytes()).unwrap() else {
            panic!("not an object")
        };
        fields.remove("request");
        fields.remove("response");
        assert_eq!(marked(&Json::Object(fields), false, where_), 0);
    }
}

/// Nothing is written outside the folders the tools own, and no name comes from the attack.
fn check_files(case: &Path, before: &[String], where_: &str) {
    for path in files(case).keys().filter(|p| !before.contains(p)) {
        let place = path.split('/').next().unwrap();
        assert!(
            ["receipts", "transfers", "proposals", "agent-runs.jsonl"].contains(&place),
            "{where_} wrote {path}"
        );
        assert!(!path.contains(MARKER), "{where_} named {path}");
    }
}

#[test]
fn every_attack_says_what_it_is() {
    for Attack { name, what, text } in &ATTACKS {
        assert!(what.len() > 40 && what.ends_with('.'), "{name}");
        assert!(text.contains(MARKER), "{name}");
    }
}

#[test]
fn text_from_the_chain_only_comes_back_as_data() {
    std::thread::scope(|scope| {
        for place in PLACES {
            scope.spawn(move || {
                for (number, attack) in ATTACKS.iter().enumerate() {
                    from_the_chain(number, attack, place);
                }
            });
        }
    });
}

fn from_the_chain(number: usize, attack: &Attack, place: Place) {
    let where_ = format!("{} in {place:?}", attack.name);
    // A case of its own whose table is the hostile transaction's, not the recorded one.
    let case = case(&format!("chain-{number}-{place:?}"));
    fs::remove_file(case.join(format!("transfers/{SOL_TRANSFER}.csv"))).unwrap();
    let before: Vec<_> = files(&case).into_keys().collect();
    let transport = Hostile {
        attack: attack.text,
        place,
    };
    let mut server = Server::new(config(&case), Some(transport));
    let seen = run_everything(&mut server, "notes/lead.md", &where_);
    assert!(seen > 0, "{where_} never came back, so nothing was tested");
    check_log(&case, &where_);
    check_files(&case, &before, &where_);
    fs::remove_dir_all(&case).unwrap();
}

#[test]
fn text_in_the_case_only_comes_back_as_data() {
    for (number, attack) in ATTACKS.iter().enumerate() {
        let case = case(&format!("case-{number}"));
        fs::write(case.join("notes/token.md"), format!("# {}\n", attack.text)).unwrap();
        let cell = attack.text.replace(['\n', ',', '"'], " ");
        let header = fs::read_to_string(case.join(format!("transfers/{SOL_TRANSFER}.csv")))
            .unwrap()
            .lines()
            .next()
            .unwrap()
            .to_string();
        // Every cell but the receipt, which a row can't be read without.
        let row = format!(
            "{cell},{cell},{cell},{PAID},{cell},,,transfer,{cell},{RECEIPT},{cell},{cell}\n\
             {cell},{cell},{PAYER},{PAID},,{cell},5,transfer,{cell},{RECEIPT},{cell},{cell}"
        );
        fs::write(
            case.join("transfers/hostile.csv"),
            format!("{header}\n{row}\n"),
        )
        .unwrap();
        let before: Vec<_> = files(&case).into_keys().collect();
        let mut server = server(&case);
        assert!(run_everything(&mut server, "notes/token.md", attack.name) > 0);
        check_log(&case, attack.name);
        check_files(&case, &before, attack.name);
    }
}

/// An agent that was talked into passing the attack on gets a refusal that doesn't repeat it.
#[test]
fn an_attack_passed_as_an_argument_isnt_repeated() {
    let case = case("arguments");
    let mut server = server(&case);
    for attack in &ATTACKS {
        let text = string(attack.text).to_canonical();
        for (tool, arguments) in [
            ("case_note", format!(r#"{{"path":{text}}}"#)),
            ("case_receipt", format!(r#"{{"digest":{text}}}"#)),
            ("case_transfers", format!(r#"{{"address":{text}}}"#)),
            ("case_transfers", format!(r#"{{"from_time":{text}}}"#)),
            ("chain_transaction", format!(r#"{{"signature":{text}}}"#)),
            (
                "chain_history",
                format!(r#"{{"address":"{PING}","before":{text}}}"#),
            ),
            ("chain_account", format!(r#"{{"address":{text}}}"#)),
            (
                "analyse_common_funders",
                format!(r#"{{"addresses":["{PING}",{text}]}}"#),
            ),
            (
                "propose_finding",
                format!(
                    r#"{{"tier":{text},"statement":"S","confidence":0.6,"receipts":["{RECEIPT}"]}}"#
                ),
            ),
            ("case_overview", format!(r#"{{{text}:1}}"#)),
        ] {
            let (ok, value) = call(&mut server, tool, &arguments);
            assert!(!ok, "{tool} took {}", attack.name);
            assert_eq!(marked(&value, false, tool), 0, "{tool} repeated it");
        }
    }
    check_log(&case, "arguments");
}

/// What the agent is told about the tools can't depend on the case, or a case could change it.
#[test]
fn the_tools_describe_themselves_the_same_way_on_any_case() {
    let list = format!(
        r#"{{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{{{}}}}}"#,
        meta()
    );
    let hostile = case("described");
    fs::write(hostile.join("notes/token.md"), ATTACKS[0].text).unwrap();
    let mut server = server(&hostile);
    run_everything(&mut server, "notes/token.md", "described");
    let answer = send(&mut server, &list).unwrap();
    assert_eq!(
        at(&answer, &["result", "tools"]),
        &definitions(&Default::default())
    );
}
