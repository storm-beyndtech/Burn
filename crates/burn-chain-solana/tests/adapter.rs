//! BW-05-05: the Solana adapter, run on public mainnet responses recorded in
//! `tests/recordings`. No test touches the network.

use std::fs;
use std::path::PathBuf;
use std::pin::pin;
use std::task::{Context, Poll, Waker};

use burn_chain_solana::{MAX_TRANSACTION_VERSION, Recorded, SolanaAdapter, SolanaTx};
use burn_core::chain::{AdapterError, Address, Amount, Asset, ChainAdapter, Page, TxId};
use burn_core::receipt::{Anchor, ChainKind};

const F: &str = "finalized";
const SOL_TRANSFER: &str =
    "5Hfwije2fm1TtUPM3YJ2nokwYEXJFeSz1AjNAB2QSsxt9McjpcAUuCNQ8fPbGJHjxWiDnh7Kn6H3GUjsa9rbH9cv";
const SWAP: &str =
    "3fHMH7DkvQoZA5FVgYy6rW78keehwcZmna8N4D9MrE37xRspL83CFXnb8oBik9Gh2xkK8jYSDEcYNWzSTFVawbHW";
const FAILED: &str =
    "64fR2kDVBhcvpq7vPx91Abs6hFkNH4dw1wfNjJDnoVPZzg4skovEXgBKWhLtF5L51e2hiiutSZzKvcd4vHAyinWY";
const PING: &str = "ping6gwBZx1ccMMFyLgkVSupUmujYrFidEXuNRPq989";
const USDC: &str = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const WSOL: &str = "So11111111111111111111111111111111111111112";

/// Runs a future that is ready at once: recorded responses never wait.
fn now<F: Future>(future: F) -> F::Output {
    match pin!(future).poll(&mut Context::from_waker(Waker::noop())) {
        Poll::Ready(output) => output,
        Poll::Pending => panic!("a recorded transport never waits"),
    }
}

fn recordings() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/recordings")
}

fn fixed_clock() -> String {
    "2026-12-18T21:30:00Z".into()
}

fn adapter() -> SolanaAdapter<Recorded> {
    SolanaAdapter::new(Recorded::from_dir(recordings()).unwrap(), "mainnet-beta")
        .with_clock(fixed_clock)
}

fn tx(id: &str) -> SolanaTx {
    now(adapter().transaction(&TxId(id.into()), F))
        .unwrap()
        .into_parts()
        .0
        .expect("the chain has this transaction")
}

fn addr(a: &str) -> Address {
    Address(a.into())
}

fn units(n: &str) -> Amount {
    Amount::from_base_units(n).unwrap()
}

#[test]
fn a_sol_transfer_reads_with_its_receipt() {
    let read = now(adapter().transaction(&TxId(SOL_TRANSFER.into()), F)).unwrap();
    let receipt = &read.receipts()[0];
    assert_eq!(read.receipts().len(), 1);
    assert_eq!(receipt.chain, ChainKind::Solana);
    assert_eq!(receipt.network, "mainnet-beta");
    assert_eq!(receipt.method, "getTransaction");
    assert_eq!(receipt.finality, F);
    assert_eq!(receipt.fetched_at, "2026-12-18T21:30:00Z");
    assert_eq!(
        receipt.anchor,
        Some(Anchor {
            number: 483_134_776,
            hash: None
        })
    );
    // The raw bytes are the recorded response, unchanged.
    let recorded = fs::read(recordings().join("tx-sol-transfer.response.json")).unwrap();
    assert_eq!(receipt.raw, recorded);
    assert!(receipt.digest().is_ok());

    let tx = read.value().as_ref().unwrap();
    assert_eq!(tx.id, TxId(SOL_TRANSFER.into()));
    assert_eq!(tx.ext.version, "legacy");
    assert!(tx.succeeded);
    assert_eq!(tx.time, Some(1_797_625_293));
    assert_eq!(tx.fee, Amount::from(5025));
    assert_eq!(tx.ext.compute_units, Some(450));
    assert_eq!(tx.signers, vec![addr(PING)]);
    assert_eq!(tx.calls.len(), 3);
    assert_eq!(tx.transfers.len(), 1);
    let t = &tx.transfers[0];
    assert_eq!((&t.from, &t.to), (&addr(PING), &addr(PING)));
    assert_eq!(t.asset, Asset::Native);
    assert_eq!(t.amount, Amount::from(7025));
    assert_eq!(t.position.0, vec![2]);
    assert_eq!(t.ext.instruction, "transfer");
}

#[test]
fn a_version_1_swap_reads_every_transfer_with_its_position() {
    let tx = tx(SWAP);
    assert_eq!(tx.ext.version, "1");
    assert!(tx.succeeded);
    assert_eq!(tx.fee, Amount::from(293_997));
    assert_eq!(
        tx.signers,
        vec![
            addr("AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51"),
            addr("7G3JWRXVPYxiW52rbQimaKM2ZjNRRCdsMMkNSo8kxoxX"),
        ]
    );
    assert_eq!(tx.calls.len(), 20);

    let legs: Vec<_> = tx
        .transfers
        .iter()
        .map(|t| {
            let asset = match &t.asset {
                Asset::Native => "SOL".to_string(),
                Asset::Token(mint) => mint.0.clone(),
            };
            (
                t.position.0.clone(),
                asset,
                t.from.0.as_str(),
                t.to.0.as_str(),
                t.amount.base_units().to_string(),
            )
        })
        .collect();
    let user = "AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51";
    let owner = "7G3JWRXVPYxiW52rbQimaKM2ZjNRRCdsMMkNSo8kxoxX";
    let temp = "3u4udZEjmFsKneB288QwsShsjXnVrTSZLPzUK9umJZLK";
    let pool = "DJNtGuBGEQiUCWE8F981M2C3ZghZt2XLD8f2sQdZ6rsZ";
    let curve = "5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1";
    let s = |x: &str| x.to_string();
    assert_eq!(
        legs,
        vec![
            (vec![0, 2], s("SOL"), user, temp, s("754475")),
            (vec![0, 6], s(USDC), owner, pool, s("6053220")),
            (vec![0, 7], s(WSOL), pool, temp, s("105261536")),
            (vec![0, 10], s(WSOL), temp, curve, s("105261536")),
            (
                vec![0, 11],
                s("5XyKkFaJpAmsH4Tf2EFj3S61W3hC5cJhxNZQQ5h1pump"),
                curve,
                owner,
                s("20586922233")
            ),
            (vec![0, 14], s("SOL"), owner, user, s("754475")),
            (
                vec![1],
                s(USDC),
                owner,
                "R4rNJHaffSUotNmqSKNEfDcJE8A7zJUkaoM5Jkd7cYX",
                s("100000")
            ),
            (
                vec![3],
                s(USDC),
                owner,
                "BFymXLMho1PPYg9rBd4r3hP1kKLCrY7JAatPEX6JaEuy",
                s("23535")
            ),
            (vec![4], s("SOL"), user, user, s("0")),
        ]
    );

    // A token leg keeps the token accounts it moved between.
    let leg = &tx.transfers[1];
    assert_eq!(leg.ext.instruction, "transfer");
    assert_eq!(
        leg.ext.source_account,
        Some(addr("EQ7zpNuz4pHaKMfpaETmVrVWxdvEBWa85hJSyAWpKUjb"))
    );
    assert_eq!(
        leg.ext.destination_account,
        Some(addr("CRKZr6Y9t2hzVNWY4gJk5eig8uznyykB4RTuGSqJDw7n"))
    );
    assert_eq!(tx.transfers[6].ext.instruction, "transferChecked");
}

#[test]
fn a_failed_transaction_moves_no_funds_but_keeps_its_fee_and_calls() {
    let tx = tx(FAILED);
    assert!(!tx.succeeded);
    assert_eq!(
        tx.ext.error.as_deref(),
        Some(r#"{"InstructionError":[1,{"Custom":7}]}"#)
    );
    assert_eq!(tx.fee, Amount::from(12_134));
    assert!(
        tx.transfers.is_empty(),
        "a failed transaction moved nothing"
    );
    assert_eq!(tx.calls.len(), 2);
    assert_eq!(tx.calls[0].ext.instruction.as_deref(), Some("transfer"));
    assert_eq!(tx.calls[1].ext.instruction, None);
    assert!(tx.calls[1].ext.data.is_some());
    assert_eq!(
        tx.signers,
        vec![addr("J3u38ytsvsTT9ccxCPsah4K7vbQMbCRyt3TK4Yr8gTRQ")]
    );
}

#[test]
fn an_unknown_signature_is_none_with_a_receipt() {
    let request: String = {
        let body = fs::read_to_string(recordings().join("tx-unknown.request.json")).unwrap();
        let start = body.find(r#""params":[""#).unwrap() + 11;
        body[start..].split('"').next().unwrap().to_string()
    };
    let read = now(adapter().transaction(&TxId(request), F)).unwrap();
    assert_eq!(*read.value(), None);
    assert_eq!(read.receipts().len(), 1);
    assert_eq!(read.receipts()[0].anchor, None);
}

#[test]
fn signatures_page_back_through_history() {
    let adapter = adapter();
    let first = now(adapter.transactions_for(
        &addr(PING),
        &Page {
            limit: 3,
            before: None,
        },
        F,
    ))
    .unwrap();
    assert_eq!(first.value().len(), 3);
    let last = first.value().last().cloned();
    let second = now(adapter.transactions_for(
        &addr(PING),
        &Page {
            limit: 3,
            before: last,
        },
        F,
    ))
    .unwrap();
    assert_eq!(second.value().len(), 3);
    assert!(second.value().iter().all(|id| !first.value().contains(id)));
    assert_eq!(
        second.value()[0],
        TxId("34XmydZHPnZ1537u54imgjgypsm47Vv8ZJ1iLzF4nUdbcRCoXTgLKhevt2Ad2F2nyR2jotexFs3CvE11oDcM6N1m".into())
    );
    assert_eq!(second.receipts()[0].method, "getSignaturesForAddress");
}

#[test]
fn accounts_read_their_balance_owner_and_size() {
    let adapter = adapter();
    let wallet = now(adapter.account(&addr(PING), F)).unwrap();
    assert_eq!(wallet.value().balance, Some(units("9262818555")));
    assert_eq!(
        wallet.value().ext.owner,
        Some(addr("11111111111111111111111111111111"))
    );
    assert!(!wallet.value().ext.executable);
    assert_eq!(wallet.value().ext.space, Some(0));
    assert_eq!(
        wallet.receipts()[0].anchor,
        Some(Anchor {
            number: 483_135_566,
            hash: None
        })
    );

    let program =
        now(adapter.account(&addr("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"), F)).unwrap();
    assert!(program.value().ext.executable);
    assert_eq!(
        program.value().ext.owner,
        Some(addr("BPFLoaderUpgradeab1e11111111111111111111111"))
    );
}

#[test]
fn an_address_with_no_account_has_no_balance() {
    let body = fs::read_to_string(recordings().join("account-never-used.request.json")).unwrap();
    let start = body.find(r#""params":[""#).unwrap() + 11;
    let address = body[start..].split('"').next().unwrap();
    let read = now(adapter().account(&addr(address), F)).unwrap();
    assert_eq!(read.value().balance, None);
    assert_eq!(read.value().ext.owner, None);
}

#[test]
fn the_anchor_is_the_newest_slot_and_its_block_hash() {
    let read = now(adapter().anchor(F)).unwrap();
    let anchor = Anchor {
        number: 483_135_594,
        hash: Some("F8qG555HvCfKB8H3PNBH9n1nRsuPDDoiozUFBdc7ABFm".into()),
    };
    assert_eq!(*read.value(), anchor);
    let methods: Vec<_> = read.receipts().iter().map(|r| r.method.as_str()).collect();
    assert_eq!(methods, ["getSlot", "getBlock"]);
    assert_eq!(read.receipts()[1].anchor, Some(anchor));
}

#[test]
fn a_block_reads_its_hash_parent_and_time() {
    let read = now(adapter().block(483_135_594, F)).unwrap();
    let block = read.value();
    assert_eq!(block.parent_slot, 483_135_593);
    assert_eq!(block.height, Some(461_137_327));
    assert_eq!(block.time, Some(1_797_625_471));
}

#[test]
fn a_skipped_slot_is_unavailable_never_a_pass() {
    match now(adapter().block(483_126_811, F)) {
        Err(AdapterError::Unavailable(why)) => assert!(why.contains("-32007"), "{why}"),
        other => panic!("expected unavailable, got {other:?}"),
    }
}

#[test]
fn processed_finality_is_refused() {
    let result = now(adapter().transaction(&TxId(SOL_TRANSFER.into()), "processed"));
    assert!(matches!(result, Err(AdapterError::Unsupported(_))));
}

#[test]
fn a_request_with_no_recording_is_a_transport_error() {
    let result = now(adapter().transaction(&TxId(SOL_TRANSFER.into()), "confirmed"));
    assert!(matches!(result, Err(AdapterError::Transport(_))));
}

#[test]
fn a_newer_transaction_version_is_unsupported() {
    let request = br#"{"jsonrpc":"2.0","id":1,"method":"getTransaction","params":["sig",{"commitment":"finalized","encoding":"jsonParsed","maxSupportedTransactionVersion":1}]}"#;
    // The error mainnet returned when asked with version 0 for a version 1 transaction,
    // with the version numbers moved up one.
    let response = br#"{"jsonrpc":"2.0","error":{"code":-32015,"message":"Transaction version (2) is not supported by the requesting client. Please try the request again with the following configuration parameter: \"maxSupportedTransactionVersion\": 2"},"id":1}"#;
    let adapter = SolanaAdapter::new(
        Recorded::default().with(request, response).unwrap(),
        "mainnet-beta",
    );
    let result = now(adapter.transaction(&TxId("sig".into()), F));
    assert!(matches!(result, Err(AdapterError::Unsupported(_))));
    assert_eq!(MAX_TRANSACTION_VERSION, 1);
}

#[test]
fn a_method_the_endpoint_does_not_serve_is_unsupported() {
    let request = br#"{"jsonrpc":"2.0","id":1,"method":"getTransaction","params":["sig",{"commitment":"finalized","encoding":"jsonParsed","maxSupportedTransactionVersion":1}]}"#;
    // What a node answers for a read it no longer serves (Agave 5.0 and RPC 2.0).
    let response =
        br#"{"jsonrpc":"2.0","error":{"code":-32601,"message":"Method not found"},"id":1}"#;
    let adapter = SolanaAdapter::new(
        Recorded::default().with(request, response).unwrap(),
        "mainnet-beta",
    );
    let result = now(adapter.transaction(&TxId("sig".into()), F));
    assert!(
        matches!(result, Err(AdapterError::Unsupported(why)) if why.contains("RPC 2.0")),
        "{result:?}"
    );
}

#[test]
fn recordings_hold_no_provider_key() {
    for entry in fs::read_dir(recordings()).unwrap() {
        let path = entry.unwrap().path();
        let text = fs::read_to_string(&path).unwrap().to_lowercase();
        for marker in [
            "api-key", "api_key", "apikey", "key=", "token=", "http://", "https://",
        ] {
            assert!(
                !text.contains(marker),
                "{} contains {marker}",
                path.display()
            );
        }
    }
}

#[test]
fn a_page_cursor_the_node_cannot_find_is_unavailable() {
    let request = br#"{"jsonrpc":"2.0","id":1,"method":"getSignaturesForAddress","params":["ping6gwBZx1ccMMFyLgkVSupUmujYrFidEXuNRPq989",{"before":"sig","commitment":"finalized","limit":3}]}"#;
    // Agave 4.0 answers -32020 when a `before` or `until` signature can't be found. Only the
    // code is from its changelog; the message here is a placeholder, and the adapter reads the code.
    let response = br#"{"jsonrpc":"2.0","error":{"code":-32020,"message":"before signature not found"},"id":1}"#;
    let adapter = SolanaAdapter::new(
        Recorded::default().with(request, response).unwrap(),
        "mainnet-beta",
    );
    let page = Page {
        limit: 3,
        before: Some(TxId("sig".into())),
    };
    let result = now(adapter.transactions_for(&addr(PING), &page, F));
    assert!(
        matches!(result, Err(AdapterError::Unavailable(_))),
        "{result:?}"
    );
}
