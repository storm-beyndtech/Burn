//! The ChainAdapter trait against two chain shapes (BW-05-03). A Solana-shaped and an
//! EVM-shaped mock both implement it, and one generic function reads both. All data is synthetic.

use std::future::{Future, ready};
use std::pin::pin;
use std::task::{Context, Poll, Waker};

use burn_core::chain::{
    Account, AdapterError, Address, Amount, Asset, Call, ChainAdapter, Page, Position, Read,
    Transaction, TransactionOf, Transfer, TxId,
};
use burn_core::receipt::{Anchor, ChainKind, Receipt};

/// Runs a future that is ready at once: the mocks never wait.
fn now<F: Future>(future: F) -> F::Output {
    match pin!(future).poll(&mut Context::from_waker(Waker::noop())) {
        Poll::Ready(output) => output,
        Poll::Pending => panic!("a mock adapter never waits"),
    }
}

fn receipt(chain: ChainKind, network: &str, method: &str, params: &str, raw: &str) -> Receipt {
    Receipt {
        chain,
        network: network.into(),
        method: method.into(),
        params: params.into(),
        finality: "finalized".into(),
        anchor: None,
        fetched_at: "2026-12-18T12:00:00Z".into(),
        raw: raw.as_bytes().to_vec(),
    }
}

// ---- Solana-shaped ----

struct Solana;

#[derive(Debug, Clone, PartialEq, Eq)]
struct SolanaTx {
    compute_units: u64,
    recent_blockhash: String,
}
#[derive(Debug, Clone, PartialEq, Eq)]
struct SolanaTransfer {
    token_account: Option<Address>,
}
#[derive(Debug, Clone, PartialEq, Eq)]
struct SolanaCall {
    data_base58: String,
}
#[derive(Debug, Clone, PartialEq, Eq)]
struct SolanaAccount {
    owner: Address,
}

impl Solana {
    fn receipt(&self, method: &str, params: &str, raw: &str) -> Receipt {
        receipt(ChainKind::Solana, "mainnet-beta", method, params, raw)
    }
}

impl ChainAdapter for Solana {
    type TransactionExt = SolanaTx;
    type TransferExt = SolanaTransfer;
    type CallExt = SolanaCall;
    type AccountExt = SolanaAccount;

    fn chain(&self) -> ChainKind {
        ChainKind::Solana
    }
    fn network(&self) -> &str {
        "mainnet-beta"
    }
    fn transaction(
        &self,
        id: &TxId,
        _finality: &str,
    ) -> impl Future<Output = Result<Read<Option<TransactionOf<Self>>>, AdapterError>> {
        let payer = Address("PayerSynthetic1111111111111111111111111111".into());
        // Two identical legs at two positions: an outer instruction and an inner one.
        let leg = |position: Vec<u32>| Transfer {
            from: payer.clone(),
            to: Address("RecipientSynthetic11111111111111111111111".into()),
            asset: Asset::Native,
            amount: Amount::from(1_000_000),
            position: Position(position),
            ext: SolanaTransfer {
                token_account: None,
            },
        };
        let tx = Transaction {
            id: id.clone(),
            anchor: Anchor {
                number: 250_000_000,
                hash: Some("BlockhashSynthetic111111111111111111111111".into()),
            },
            time: Some(1_700_000_000),
            succeeded: true,
            signers: vec![payer.clone()],
            fee: Amount::from(5_000),
            transfers: vec![leg(vec![0]), leg(vec![1, 0])],
            calls: vec![Call {
                program: Address("11111111111111111111111111111111".into()),
                position: Position(vec![0]),
                ext: SolanaCall {
                    data_base58: "3Bxs4h24hBtQy9rw".into(),
                },
            }],
            ext: SolanaTx {
                compute_units: 450,
                recent_blockhash: "BlockhashSynthetic111111111111111111111111".into(),
            },
        };
        let r = self.receipt(
            "getTransaction",
            &format!(r#"["{}"]"#, id.0),
            r#"{"jsonrpc":"2.0","result":{},"id":1}"#,
        );
        ready(Read::new(self, Some(tx), vec![r]))
    }
    fn transactions_for(
        &self,
        address: &Address,
        page: &Page,
        _finality: &str,
    ) -> impl Future<Output = Result<Read<Vec<TxId>>, AdapterError>> {
        let r = self.receipt(
            "getSignaturesForAddress",
            &format!(r#"["{}",{{"limit":{}}}]"#, address.0, page.limit),
            r#"{"jsonrpc":"2.0","result":[],"id":1}"#,
        );
        ready(Read::new(self, vec![TxId("SigSynthetic1".into())], vec![r]))
    }
    fn account(
        &self,
        address: &Address,
        _finality: &str,
    ) -> impl Future<Output = Result<Read<Account<SolanaAccount>>, AdapterError>> {
        let r = self.receipt(
            "getAccountInfo",
            &format!(r#"["{}"]"#, address.0),
            r#"{"jsonrpc":"2.0","result":{"value":null},"id":1}"#,
        );
        let account = Account {
            address: address.clone(),
            balance: None,
            ext: SolanaAccount {
                owner: Address("11111111111111111111111111111111".into()),
            },
        };
        ready(Read::new(self, account, vec![r]))
    }
    fn anchor(&self, _finality: &str) -> impl Future<Output = Result<Read<Anchor>, AdapterError>> {
        let r = self.receipt(
            "getSlot",
            "[]",
            r#"{"jsonrpc":"2.0","result":250000000,"id":1}"#,
        );
        ready(Read::new(
            self,
            Anchor {
                number: 250_000_000,
                hash: None,
            },
            vec![r],
        ))
    }
}

// ---- EVM-shaped ----

struct Evm;

#[derive(Debug, Clone, PartialEq, Eq)]
struct EvmTx {
    gas_used: u64,
    nonce: u64,
}
#[derive(Debug, Clone, PartialEq, Eq)]
struct EvmTransfer {
    log_index: Option<u32>,
}
#[derive(Debug, Clone, PartialEq, Eq)]
struct EvmCall {
    selector: [u8; 4],
}
#[derive(Debug, Clone, PartialEq, Eq)]
struct EvmAccount {
    has_code: bool,
}

impl Evm {
    fn receipt(&self, method: &str, params: &str, raw: &str) -> Receipt {
        receipt(ChainKind::Evm, "eip155:8453", method, params, raw)
    }
}

impl ChainAdapter for Evm {
    type TransactionExt = EvmTx;
    type TransferExt = EvmTransfer;
    type CallExt = EvmCall;
    type AccountExt = EvmAccount;

    fn chain(&self) -> ChainKind {
        ChainKind::Evm
    }
    fn network(&self) -> &str {
        "eip155:8453"
    }
    fn transaction(
        &self,
        id: &TxId,
        _finality: &str,
    ) -> impl Future<Output = Result<Read<Option<TransactionOf<Self>>>, AdapterError>> {
        let sender = Address("0x00000000000000000000000000000000000000aa".into());
        let token = Address("0x00000000000000000000000000000000000000cc".into());
        let tx = Transaction {
            id: id.clone(),
            anchor: Anchor { number: 24_000_000, hash: Some(format!("0x{}", "ab".repeat(32))) },
            time: Some(1_700_000_002),
            succeeded: false,
            signers: vec![sender.clone()],
            fee: Amount::from_base_units("21000000000000").unwrap(),
            // A token amount far beyond u64, and a reverted call: both still recorded.
            transfers: vec![Transfer {
                from: sender,
                to: Address("0x00000000000000000000000000000000000000bb".into()),
                asset: Asset::Token(token.clone()),
                amount: Amount::from_base_units("115792089237316195423570985008687907853269984665640564039457584007913129639935").unwrap(),
                position: Position(vec![3]),
                ext: EvmTransfer { log_index: Some(3) },
            }],
            calls: vec![Call { program: token, position: Position(vec![0]), ext: EvmCall { selector: [0xa9, 0x05, 0x9c, 0xbb] } }],
            ext: EvmTx { gas_used: 51_000, nonce: 7 },
        };
        let receipts = vec![
            self.receipt(
                "eth_getTransactionByHash",
                &format!(r#"["{}"]"#, id.0),
                r#"{"jsonrpc":"2.0","result":{},"id":1}"#,
            ),
            self.receipt(
                "eth_getTransactionReceipt",
                &format!(r#"["{}"]"#, id.0),
                r#"{"jsonrpc":"2.0","result":{"status":"0x0"},"id":2}"#,
            ),
        ];
        ready(Read::new(self, Some(tx), receipts))
    }
    fn transactions_for(
        &self,
        _address: &Address,
        _page: &Page,
        _finality: &str,
    ) -> impl Future<Output = Result<Read<Vec<TxId>>, AdapterError>> {
        // Plain EVM JSON-RPC has no address history; an adapter says so instead of guessing.
        ready(Err(AdapterError::Unsupported(
            "address history needs an indexer on EVM chains",
        )))
    }
    fn account(
        &self,
        address: &Address,
        _finality: &str,
    ) -> impl Future<Output = Result<Read<Account<EvmAccount>>, AdapterError>> {
        let r = self.receipt(
            "eth_getBalance",
            &format!(r#"["{}","finalized"]"#, address.0),
            r#"{"jsonrpc":"2.0","result":"0x0","id":1}"#,
        );
        ready(Read::new(
            self,
            Account {
                address: address.clone(),
                balance: Some(Amount::from(0)),
                ext: EvmAccount { has_code: false },
            },
            vec![r],
        ))
    }
    fn anchor(&self, _finality: &str) -> impl Future<Output = Result<Read<Anchor>, AdapterError>> {
        let r = self.receipt(
            "eth_getBlockByNumber",
            r#"["finalized",false]"#,
            r#"{"jsonrpc":"2.0","result":{"number":"0x16e3600"},"id":1}"#,
        );
        ready(Read::new(
            self,
            Anchor {
                number: 24_000_000,
                hash: None,
            },
            vec![r],
        ))
    }
}

// ---- One generic reader for both ----

struct Summary {
    receipts: usize,
    transfers: usize,
    distinct_positions: usize,
    succeeded: bool,
}

fn summarise<A: ChainAdapter>(adapter: &A, id: &str) -> Summary {
    let read = now(adapter.transaction(&TxId(id.into()), "finalized")).expect("read");
    for r in read.receipts() {
        assert_eq!(r.chain, adapter.chain());
        assert_eq!(r.network, adapter.network());
        r.digest().expect("every receipt has a digest");
    }
    let tx = read.value().as_ref().expect("found");
    let mut positions: Vec<_> = tx.transfers.iter().map(|t| &t.position).collect();
    positions.sort();
    positions.dedup();
    Summary {
        receipts: read.receipts().len(),
        transfers: tx.transfers.len(),
        distinct_positions: positions.len(),
        succeeded: tx.succeeded,
    }
}

#[test]
fn both_shapes_implement_the_trait_and_return_receipts() {
    let sol = summarise(&Solana, "SigSynthetic1");
    assert_eq!(
        (
            sol.receipts,
            sol.transfers,
            sol.distinct_positions,
            sol.succeeded
        ),
        (1, 2, 2, true)
    );
    let evm = summarise(&Evm, "0xsynthetic");
    assert_eq!(
        (
            evm.receipts,
            evm.transfers,
            evm.distinct_positions,
            evm.succeeded
        ),
        (2, 1, 1, false)
    );
}

#[test]
fn every_other_call_returns_receipts() {
    let who = Address("Synthetic".into());
    let page = Page {
        limit: 10,
        before: None,
    };
    assert!(
        !now(Solana.transactions_for(&who, &page, "finalized"))
            .unwrap()
            .receipts()
            .is_empty()
    );
    assert!(
        !now(Solana.account(&who, "finalized"))
            .unwrap()
            .receipts()
            .is_empty()
    );
    assert!(
        !now(Solana.anchor("finalized"))
            .unwrap()
            .receipts()
            .is_empty()
    );
    assert!(
        !now(Evm.account(&who, "finalized"))
            .unwrap()
            .receipts()
            .is_empty()
    );
    assert!(!now(Evm.anchor("finalized")).unwrap().receipts().is_empty());
    assert_eq!(
        now(Evm.transactions_for(&who, &page, "finalized")).unwrap_err(),
        AdapterError::Unsupported("address history needs an indexer on EVM chains")
    );
}

#[test]
fn chain_detail_stays_typed() {
    let sol = now(Solana.transaction(&TxId("SigSynthetic1".into()), "finalized"))
        .unwrap()
        .into_parts()
        .0
        .unwrap();
    assert_eq!(sol.ext.compute_units, 450);
    assert_eq!(sol.calls[0].ext.data_base58, "3Bxs4h24hBtQy9rw");
    let evm = now(Evm.transaction(&TxId("0xsynthetic".into()), "finalized"))
        .unwrap()
        .into_parts()
        .0
        .unwrap();
    assert_eq!(evm.ext.nonce, 7);
    assert_eq!(evm.calls[0].ext.selector, [0xa9, 0x05, 0x9c, 0xbb]);
    assert_eq!(
        evm.transfers[0].amount.base_units().len(),
        78,
        "uint256 max kept exactly"
    );
}

#[test]
fn a_read_needs_receipts_from_its_own_chain_and_network() {
    assert!(matches!(
        Read::new(&Solana, (), vec![]),
        Err(AdapterError::InvalidResponse(_))
    ));
    let foreign = receipt(
        ChainKind::Evm,
        "eip155:8453",
        "eth_chainId",
        "[]",
        r#"{"result":"0x2105"}"#,
    );
    assert!(matches!(
        Read::new(&Solana, (), vec![foreign]),
        Err(AdapterError::InvalidResponse(_))
    ));
    let other_cluster = receipt(
        ChainKind::Solana,
        "devnet",
        "getSlot",
        "[]",
        r#"{"result":1}"#,
    );
    assert!(matches!(
        Read::new(&Solana, (), vec![other_cluster]),
        Err(AdapterError::InvalidResponse(_))
    ));
}

#[test]
fn amounts_are_whole_base_units() {
    assert_eq!(
        Amount::from_base_units("000123").unwrap().base_units(),
        "123"
    );
    for bad in ["", "-1", "1.5", "1e3", "abc"] {
        assert_eq!(Amount::from_base_units(bad), None, "{bad}");
    }
}
