//! BW-05-08: `burn verify` (ADR-025, amended).
//!
//! Each test copies the golden case folder (`tests/case-folder/`, real mainnet reads) and
//! verifies it against a scripted reader that answers each request with the stored response,
//! a changed one, an RPC error or no answer at all.

use std::cell::RefCell;
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::pin::pin;
use std::task::{Context, Poll, Waker};

use burn_core::case::CaseFolder;
use burn_core::receipt::{ChainKind, Json, parse};
use burn_core::verify::{
    ChainCheck, Endpoint, Reader, Report, Stored, moving_read, to_json, verify,
};

const SOL_TRANSFER: &str = "2051ca9b2f07bf1e00be765696bd94bc99dfc549316dc4c4a3e181b3e260ec11";
const SWAP: &str = "e8252d19d4986b19d7bdba82571618e29c22e3271853666ffd03f32e67648130";
const FAILED: &str = "358646165c9f0ea5d6bd230c5190b890c31b4cb199f28820a519c80c0e71f12f";
const ACCOUNT: &str = "12fd48b6afbf3e0208406779b0804a2c48df3071e45ecdef22f7e5e6ca26502e";
const SLOT: &str = "90ded18ca4a04922c4f7e391a0b8f4135cf4fa49ccfc8ceabda154988365c7d4";
const BLOCK: &str = "b0e9eca766aa1080c5cd6e07ce86edd9e7795e68b1edfe53056ecfc69e796f36";

fn now<F: Future>(future: F) -> F::Output {
    match pin!(future).poll(&mut Context::from_waker(Waker::noop())) {
        Poll::Ready(output) => output,
        Poll::Pending => panic!("a scripted reader never waits"),
    }
}

/// A copy of the golden case folder.
fn case(name: &str) -> PathBuf {
    let from = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/case-folder/receipts");
    let root = std::env::temp_dir().join(format!("burn-verify-{}-{name}", std::process::id()));
    let _ = fs::remove_dir_all(&root);
    fs::create_dir_all(root.join("receipts")).unwrap();
    for entry in fs::read_dir(from).unwrap() {
        let entry = entry.unwrap();
        fs::copy(entry.path(), root.join("receipts").join(entry.file_name())).unwrap();
    }
    root
}

fn receipt_field(root: &Path, digest: &str, name: &str) -> Json {
    let Json::Object(mut fields) =
        parse(&fs::read(root.join(format!("receipts/{digest}.json"))).unwrap()).unwrap()
    else {
        panic!("a receipt is an object")
    };
    fields.remove(name).unwrap()
}

/// The stored response of a receipt, parsed.
fn stored(root: &Path, digest: &str) -> Json {
    parse(&fs::read(root.join(format!("receipts/{digest}.response.json"))).unwrap()).unwrap()
}

/// Answers each request by its digest: the stored response unless the script says otherwise.
struct Scripted {
    answers: BTreeMap<(String, String), Result<Vec<u8>, String>>,
    reads: RefCell<Vec<(String, String)>>,
}

impl Scripted {
    /// Every receipt answered with its stored response, under a different request id.
    fn stored(root: &Path) -> Self {
        let mut answers = BTreeMap::new();
        for digest in [SOL_TRANSFER, SWAP, FAILED, ACCOUNT, SLOT, BLOCK] {
            let mut response = stored(root, digest);
            if let Json::Object(fields) = &mut response {
                fields.insert("id".into(), Json::Number("99".into()));
            }
            answers.insert(key(root, digest), Ok(response.to_canonical().into_bytes()));
        }
        Self {
            answers,
            reads: RefCell::new(Vec::new()),
        }
    }

    fn answer(mut self, root: &Path, digest: &str, answer: Result<Vec<u8>, String>) -> Self {
        self.answers.insert(key(root, digest), answer);
        self
    }

    /// The stored response with one value changed.
    fn changed(self, root: &Path, digest: &str, path: &[&str], value: Json) -> Self {
        let mut response = stored(root, digest);
        set(&mut response, path, value);
        self.answer(root, digest, Ok(response.to_canonical().into_bytes()))
    }
}

fn key(root: &Path, digest: &str) -> (String, String) {
    let Json::String(method) = receipt_field(root, digest, "method") else {
        panic!("method is text")
    };
    (method, receipt_field(root, digest, "params").to_canonical())
}

fn set(json: &mut Json, path: &[&str], value: Json) {
    let Some((first, rest)) = path.split_first() else {
        *json = value;
        return;
    };
    let next = match json {
        Json::Object(fields) => fields.get_mut(*first).unwrap(),
        Json::Array(items) => items.get_mut(first.parse::<usize>().unwrap()).unwrap(),
        _ => panic!("no {first} here"),
    };
    set(next, rest, value);
}

impl Reader for Scripted {
    async fn read(&self, method: &str, params: &str) -> Result<Vec<u8>, String> {
        let key = (method.to_string(), params.to_string());
        self.reads.borrow_mut().push(key.clone());
        self.answers
            .get(&key)
            .cloned()
            .unwrap_or_else(|| Err(format!("nothing scripted for {method}")))
    }
}

fn live(root: &Path, reader: &Scripted) -> Report {
    let endpoint = Endpoint {
        reader,
        chain: ChainKind::Solana,
        network: "mainnet-beta",
    };
    now(verify(&CaseFolder::new(root), Some(endpoint))).unwrap()
}

fn outcome<'a>(report: &'a Report, digest: &str) -> &'a burn_core::verify::Outcome {
    report.receipts.iter().find(|o| o.digest == digest).unwrap()
}

#[test]
fn the_same_response_under_a_different_request_id_matches() {
    let root = case("match");
    let reader = Scripted::stored(&root);
    let report = live(&root, &reader);
    assert_eq!(report.receipts.len(), 6);
    for o in &report.receipts {
        assert_eq!(o.stored, Stored::Match, "{}", o.digest);
        assert_eq!(o.chain, ChainCheck::Match, "{}", o.digest);
    }
    assert_eq!(report.exit_code(), 0);
    // Every receipt was read again, each request once.
    assert_eq!(reader.reads.borrow().len(), 6);
}

#[test]
fn a_changed_response_is_a_mismatch_with_a_diff() {
    let root = case("mismatch");
    let reader = Scripted::stored(&root).changed(
        &root,
        SOL_TRANSFER,
        &["result", "meta", "fee"],
        Json::Number("5026".into()),
    );
    let report = live(&root, &reader);
    let ChainCheck::Mismatch(diff) = &outcome(&report, SOL_TRANSFER).chain else {
        panic!("expected a mismatch")
    };
    assert_eq!(diff.differences.len(), 1);
    assert_eq!(diff.differences[0].path, "result.meta.fee");
    assert_eq!(diff.differences[0].stored.as_deref(), Some("5025"));
    assert_eq!(diff.differences[0].now.as_deref(), Some("5026"));
    // The stored bytes are still what the receipt names.
    assert_eq!(outcome(&report, SOL_TRANSFER).stored, Stored::Match);
    assert_eq!(report.exit_code(), 2);
}

#[test]
fn a_changed_inner_instruction_is_a_mismatch() {
    let root = case("inner");
    let path = [
        "result",
        "meta",
        "innerInstructions",
        "0",
        "instructions",
        "0",
        "parsed",
        "info",
        "wallet",
    ];
    let reader = Scripted::stored(&root).changed(
        &root,
        SWAP,
        &path,
        Json::String("11111111111111111111111111111111".into()),
    );
    let report = live(&root, &reader);
    let ChainCheck::Mismatch(diff) = &outcome(&report, SWAP).chain else {
        panic!("expected a mismatch")
    };
    assert_eq!(
        diff.differences[0].path,
        "result.meta.innerInstructions[0].instructions[0].parsed.info.wallet"
    );
    assert_eq!(report.exit_code(), 2);
}

#[test]
fn pruned_history_is_unavailable_never_a_pass() {
    let root = case("pruned");
    let pruned = br#"{"jsonrpc":"2.0","error":{"code":-32009,"message":"Slot 1 was skipped, or missing in long-term storage"},"id":1}"#;
    let reader = Scripted::stored(&root).answer(&root, FAILED, Ok(pruned.to_vec()));
    let report = live(&root, &reader);
    let ChainCheck::Unavailable(why) = &outcome(&report, FAILED).chain else {
        panic!("expected unavailable")
    };
    assert!(why.contains("-32009"), "{why}");
    assert_eq!(report.exit_code(), 3);
}

#[test]
fn an_endpoint_with_no_record_of_a_read_is_unavailable() {
    let root = case("no-record");
    let null = br#"{"jsonrpc":"2.0","result":null,"id":1}"#;
    let reader = Scripted::stored(&root)
        .answer(&root, SWAP, Ok(null.to_vec()))
        .answer(&root, BLOCK, Ok(null.to_vec()));
    let report = live(&root, &reader);
    for digest in [SWAP, BLOCK] {
        let ChainCheck::Unavailable(why) = &outcome(&report, digest).chain else {
            panic!("expected unavailable for {digest}")
        };
        assert!(why.contains("no record"), "{why}");
    }
    assert_eq!(report.exit_code(), 3);

    // One field gone from an answer that is there is still a contradiction.
    let reader = Scripted::stored(&root).changed(&root, SWAP, &["result", "meta"], Json::Null);
    assert!(matches!(
        outcome(&live(&root, &reader), SWAP).chain,
        ChainCheck::Mismatch(_)
    ));
}

#[test]
fn no_answer_is_unavailable() {
    let root = case("timeout");
    let reader = Scripted::stored(&root).answer(&root, SWAP, Err("timed out".into()));
    let report = live(&root, &reader);
    assert_eq!(
        outcome(&report, SWAP).chain,
        ChainCheck::Unavailable("timed out".into())
    );
    assert_eq!(report.exit_code(), 3);
}

#[test]
fn a_mismatch_outranks_an_incomplete_check() {
    let root = case("outranks");
    let reader = Scripted::stored(&root)
        .answer(&root, SWAP, Err("timed out".into()))
        .changed(
            &root,
            BLOCK,
            &["result", "blockhash"],
            Json::String("11111111111111111111111111111111".into()),
        );
    assert_eq!(live(&root, &reader).exit_code(), 2);
}

#[test]
fn a_moving_read_that_moved_is_unavailable_not_a_mismatch() {
    let root = case("moving");
    let reader = Scripted::stored(&root)
        .changed(
            &root,
            ACCOUNT,
            &["result", "context", "slot"],
            Json::Number("483200000".into()),
        )
        .changed(&root, SLOT, &["result"], Json::Number("483200000".into()));
    let report = live(&root, &reader);
    for digest in [ACCOUNT, SLOT] {
        let ChainCheck::Unavailable(why) = &outcome(&report, digest).chain else {
            panic!("expected unavailable for {digest}")
        };
        assert!(why.starts_with("a moving read"), "{why}");
    }
    assert_eq!(report.exit_code(), 3);
}

#[test]
fn which_reads_move() {
    assert!(moving_read("getTransaction", "[]").is_none());
    assert!(moving_read("getBlock", "[1]").is_none());
    assert!(moving_read("getSlot", "[]").is_some());
    assert!(moving_read("getAccountInfo", "[]").is_some());
    assert!(moving_read("getSignaturesForAddress", r#"["a",{"limit":20}]"#).is_some());
    assert!(
        moving_read(
            "getSignaturesForAddress",
            r#"["a",{"before":"b","limit":20}]"#
        )
        .is_none()
    );
}

#[test]
fn an_endpoint_on_another_network_is_unavailable() {
    let root = case("network");
    let reader = Scripted::stored(&root);
    let endpoint = Endpoint {
        reader: &reader,
        chain: ChainKind::Solana,
        network: "devnet",
    };
    let report = now(verify(&CaseFolder::new(&root), Some(endpoint))).unwrap();
    assert!(
        report
            .receipts
            .iter()
            .all(|o| matches!(o.chain, ChainCheck::Unavailable(_)))
    );
    assert!(
        reader.reads.borrow().is_empty(),
        "nothing is sent to the wrong network"
    );
    assert_eq!(report.exit_code(), 3);
}

#[test]
fn off_chain_sources_are_cited_not_verified() {
    let root = case("off-chain");
    fs::write(
        root.join("evidence.json"),
        r#"{"records":[{"id":"E-5","title":"A post","source":"https://example.org/post"}],"claims":[]}"#,
    )
    .unwrap();
    let reader = Scripted::stored(&root);
    let report = live(&root, &reader);
    assert_eq!(report.off_chain.len(), 1);
    assert_eq!(report.off_chain[0].id, "E-5");
    assert_eq!(
        report.exit_code(),
        0,
        "a cited source neither passes nor fails"
    );
    let json = to_json(&report).to_canonical();
    assert!(
        json.contains(r#""result":"cited, not chain-verifiable""#),
        "{json}"
    );
}

#[test]
fn offline_checks_the_stored_bytes_and_sends_nothing() {
    let root = case("offline");
    let report = now(verify::<Scripted>(&CaseFolder::new(&root), None)).unwrap();
    assert!(report.offline);
    for o in &report.receipts {
        assert_eq!(o.stored, Stored::Match);
        assert_eq!(o.chain, ChainCheck::NotRequested);
    }
    assert_eq!(report.exit_code(), 0);

    // Changed bytes are a mismatch; gone bytes are missing.
    fs::write(root.join(format!("receipts/{SWAP}.response.json")), b"{}").unwrap();
    fs::remove_file(root.join(format!("receipts/{BLOCK}.response.json"))).unwrap();
    let report = now(verify::<Scripted>(&CaseFolder::new(&root), None)).unwrap();
    assert!(matches!(outcome(&report, SWAP).stored, Stored::Mismatch(_)));
    assert!(matches!(outcome(&report, BLOCK).stored, Stored::Missing(_)));
    assert_eq!(report.exit_code(), 2);
}

#[test]
fn json_lists_every_outcome() {
    let root = case("json");
    let reader = Scripted::stored(&root).answer(&root, SWAP, Err("timed out".into()));
    let json = to_json(&live(&root, &reader));
    let Json::Object(fields) = &json else {
        panic!("an object")
    };
    let Some(Json::Array(receipts)) = fields.get("receipts") else {
        panic!("receipts")
    };
    assert_eq!(receipts.len(), 6);
    assert_eq!(fields.get("exitCode"), Some(&Json::Number("3".into())));
    assert_eq!(
        fields.get("rules"),
        Some(&Json::String("burn-compare/2".into()))
    );
    let text = json.to_canonical();
    assert!(
        text.contains(r#""reason":"timed out","result":"unavailable""#),
        "{text}"
    );
}
