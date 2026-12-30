//! BW-05-15: a whole block's transfers. The block is made here from three recorded mainnet
//! transactions of one block, so what a transaction reads as in a block can be held against what
//! it reads as on its own. The smaller cases are synthetic.

use std::fs;
use std::path::PathBuf;
use std::pin::pin;
use std::task::{Context, Poll, Waker};

use burn_chain_solana::{DECODER, Recorded, SolanaAdapter, SolanaBlock};
use burn_core::chain::{AdapterError, Asset, ChainAdapter, TxId};
use burn_core::receipt::{Json, parse};

const F: &str = "finalized";
const SLOT: u64 = 483_134_776;
const RECORDED: [&str; 3] = ["tx-sol-transfer", "tx-token-swap", "tx-failed"];

fn now<F: Future>(future: F) -> F::Output {
    match pin!(future).poll(&mut Context::from_waker(Waker::noop())) {
        Poll::Ready(output) => output,
        Poll::Pending => panic!("a recorded transport never waits"),
    }
}

fn recordings() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/recordings")
}

/// A recorded transaction as a block lists it: without the slot and time the block states once.
fn in_a_block(name: &str) -> Json {
    let raw = fs::read(recordings().join(format!("{name}.response.json"))).unwrap();
    let Json::Object(mut response) = parse(&raw).unwrap() else {
        panic!("not an object")
    };
    let Some(Json::Object(mut tx)) = response.remove("result") else {
        panic!("no result")
    };
    tx.remove("slot");
    tx.remove("blockTime");
    Json::Object(tx)
}

fn block_of(transactions: &[String], parent: u64) -> String {
    format!(
        r#"{{"jsonrpc":"2.0","id":1,"result":{{"blockHeight":1,"blockTime":1797625293,"blockhash":"thisBlock","parentSlot":{parent},"previousBlockhash":"theBlockBefore","transactions":[{}]}}}}"#,
        transactions.join(",")
    )
}

fn request(slot: u64) -> String {
    format!(
        r#"{{"id":1,"jsonrpc":"2.0","method":"getBlock","params":[{slot},{{"commitment":"finalized","encoding":"jsonParsed","maxSupportedTransactionVersion":1,"rewards":false,"transactionDetails":"full"}}]}}"#
    )
}

fn answering(request: &str, response: &str) -> SolanaAdapter<Recorded> {
    let recorded = Recorded::from_dir(recordings()).unwrap();
    SolanaAdapter::new(
        recorded
            .with(request.as_bytes(), response.as_bytes())
            .unwrap(),
        "mainnet-beta",
    )
}

fn read(response: &str) -> Result<SolanaBlock, AdapterError> {
    now(answering(&request(SLOT), response).block_transfers(SLOT, F)).map(|r| r.into_parts().0)
}

/// A one-instruction transaction between made-up accounts, with their balances before and after.
fn made_up(id: &str, accounts: &[(&str, u64, u64)], instructions: &str) -> String {
    let list = |f: &dyn Fn(&(&str, u64, u64)) -> String| {
        accounts.iter().map(f).collect::<Vec<_>>().join(",")
    };
    format!(
        r#"{{"meta":{{"err":null,"fee":5000,"innerInstructions":[],"preBalances":[{}],"postBalances":[{}],"preTokenBalances":[],"postTokenBalances":[]}},"transaction":{{"signatures":["{id}"],"message":{{"accountKeys":[{}],"instructions":[{instructions}]}}}},"version":"legacy"}}"#,
        list(&|a| a.1.to_string()),
        list(&|a| a.2.to_string()),
        list(&|a| format!(r#"{{"pubkey":"{}","signer":false}}"#, a.0)),
    )
}

fn pays(from: &str, to: &str, lamports: u64) -> String {
    format!(
        r#"{{"program":"system","programId":"11111111111111111111111111111111","parsed":{{"type":"transfer","info":{{"source":"{from}","destination":"{to}","lamports":{lamports}}}}}}}"#
    )
}

fn token_transfer(from: &str, to: &str, amount: u64) -> String {
    format!(
        r#"{{"program":"spl-token","programId":"Token","parsed":{{"type":"transfer","info":{{"source":"{from}","destination":"{to}","authority":"owner","amount":"{amount}"}}}}}}"#
    )
}

#[test]
fn a_transaction_reads_the_same_in_its_block_as_on_its_own() {
    let transactions: Vec<String> = RECORDED
        .iter()
        .map(|name| in_a_block(name).to_canonical())
        .collect();
    let response = block_of(&transactions, SLOT - 1);
    let adapter = answering(&request(SLOT), &response);
    let read = now(adapter.block_transfers(SLOT, F)).unwrap();
    let block = read.value();
    assert_eq!((block.number, block.parent_number), (SLOT, SLOT - 1));
    assert_eq!(
        (block.hash.as_str(), block.parent_hash.as_str()),
        ("thisBlock", "theBlockBefore")
    );
    assert_eq!((block.total, block.failed), (3, 1));
    assert_eq!(block.decoder, DECODER);
    assert!(block.undecoded.is_empty());
    assert_eq!(block.transactions.len(), 2, "the failed one moved nothing");
    for tx in &block.transactions {
        let alone = now(adapter.transaction(&tx.id, F)).unwrap().into_parts().0;
        assert_eq!(Some(tx), alone.as_ref());
    }
    // The receipt is the whole response, anchored to the block it names.
    let receipt = &read.receipts()[0];
    assert_eq!(receipt.raw, response.as_bytes());
    let anchor = receipt.anchor.as_ref().unwrap();
    assert_eq!(
        (anchor.number, anchor.hash.as_deref()),
        (SLOT, Some("thisBlock"))
    );
}

#[test]
fn a_transaction_that_cannot_be_decoded_is_listed_and_the_rest_is_kept() {
    let block = read(&block_of(
        &[
            made_up(
                "good",
                &[("a", 100_000, 85_000), ("b", 0, 10_000)],
                &pays("a", "b", 10_000),
            ),
            // No balance and no instruction names this token's mint.
            made_up("bad", &[("a", 9000, 4000)], &token_transfer("x", "y", 5)),
        ],
        SLOT - 1,
    ))
    .unwrap();
    assert_eq!(block.transactions.len(), 1);
    assert_eq!(block.undecoded.len(), 1);
    assert_eq!(block.undecoded[0].id, TxId("bad".into()));
    assert!(
        block.undecoded[0].why.contains("no mint"),
        "{:?}",
        block.undecoded
    );
}

#[test]
fn an_account_opened_and_closed_in_one_transaction_has_its_mint() {
    let opened = r#"{"program":"spl-token","programId":"Token","parsed":{"type":"initializeAccount3","info":{"account":"x","mint":"theMint","owner":"owner"}}}"#;
    let instructions = format!("{opened},{}", token_transfer("x", "x", 5));
    let block = read(&block_of(
        &[made_up("short", &[("a", 9000, 4000)], &instructions)],
        SLOT - 1,
    ))
    .unwrap();
    assert!(block.undecoded.is_empty(), "{:?}", block.undecoded);
    let transfer = &block.transactions[0].transfers[0];
    assert!(matches!(&transfer.asset, Asset::Token(mint) if mint.0 == "theMint"));
}

#[test]
fn sol_that_moves_with_no_transfer_stated_is_counted() {
    let accounts = |b_after| [("a", 100_000, 85_000), ("b", 0, b_after)];
    let one = pays("a", "b", 10_000);
    let count = |tx: String| read(&block_of(&[tx], SLOT - 1)).unwrap().unstated;
    // The transfer and the fee explain every balance.
    assert_eq!(count(made_up("t", &accounts(10_000), &one)), 0);
    // `b` also got 7 lamports that no instruction states.
    assert_eq!(count(made_up("t", &accounts(10_007), &one)), 1);
}

#[test]
fn a_block_built_on_a_later_one_is_refused() {
    match read(&block_of(&[], SLOT)) {
        Err(AdapterError::InvalidResponse(why)) => assert!(why.contains("parent"), "{why}"),
        other => panic!("expected a refusal, got {other:?}"),
    }
}

#[test]
fn a_block_the_node_no_longer_has_is_unavailable() {
    for error in [
        r#"{"code":-32001,"message":"Block 1 cleaned up, does not exist on node. First available block: 9"}"#,
        r#"{"code":-32007,"message":"Slot 1 was skipped, or missing due to ledger jump to recent snapshot"}"#,
        r#"{"code":-32009,"message":"Slot 1 was skipped, or missing in long-term storage"}"#,
    ] {
        let answer = read(&format!(r#"{{"jsonrpc":"2.0","id":1,"error":{error}}}"#));
        assert!(
            matches!(answer, Err(AdapterError::Unavailable(_))),
            "{answer:?}"
        );
    }
    let nothing = read(r#"{"jsonrpc":"2.0","id":1,"result":null}"#);
    assert!(
        matches!(nothing, Err(AdapterError::Unavailable(_))),
        "{nothing:?}"
    );
}

#[test]
fn slots_with_blocks_are_asked_for_half_open() {
    let adapter = answering(
        r#"{"id":1,"jsonrpc":"2.0","method":"getBlocks","params":[10,13,{"commitment":"finalized"}]}"#,
        r#"{"jsonrpc":"2.0","id":1,"result":[10,12,13]}"#,
    );
    let read = now(adapter.slots_with_blocks(10, 14, F)).unwrap();
    assert_eq!(read.value(), &[10, 12, 13]);
    assert!(now(adapter.slots_with_blocks(14, 14, F)).is_err());
}

#[test]
fn the_first_slot_with_a_block_may_not_be_there_yet() {
    let ask = r#"{"id":1,"jsonrpc":"2.0","method":"getBlocksWithLimit","params":[10,1,{"commitment":"finalized"}]}"#;
    for (answer, expected) in [("[11]", Some(11)), ("[]", None)] {
        let response = format!(r#"{{"jsonrpc":"2.0","id":1,"result":{answer}}}"#);
        let read = now(answering(ask, &response).first_slot_with_block(10, F)).unwrap();
        assert_eq!(read.value(), &expected);
    }
}
