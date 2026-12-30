//! The chain adapter trait (ADR-025). Shared concepts live here: address, transaction,
//! transfer, program or contract call, and block anchor. What only one chain has sits behind
//! the adapter's typed extension fields. The trait is shaped against Solana and an EVM chain
//! together, so it isn't Solana-shaped.
//!
//! Every call returns a [`Read`]: the value together with the receipts it was read from.

use std::fmt;
use std::future::Future;

use crate::receipt::{Anchor, CanonicalError, ChainKind, Receipt};

/// An address in the chain's own text form: base58 on Solana, `0x` hex on EVM chains.
#[derive(Debug, Clone, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub struct Address(pub String);

/// A transaction id: a signature on Solana, a transaction hash on EVM chains.
#[derive(Debug, Clone, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub struct TxId(pub String);

/// Where something sits inside its transaction, outermost first: an instruction and its inner
/// instruction on Solana, a log index on EVM chains. Two identical legs at two positions are two
/// things.
#[derive(Debug, Clone, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub struct Position(pub Vec<u32>);

/// What moved: the chain's native coin, or a token identified by its mint or contract.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub enum Asset {
    Native,
    Token(Address),
}

/// An amount in the asset's smallest unit (lamports, wei, token base units), exact at any size.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct Amount {
    base_units: String,
}

impl Amount {
    /// Reads a non-negative decimal integer; leading zeros are dropped. Anything else, a
    /// fraction or a sign included, is refused.
    pub fn from_base_units(text: &str) -> Option<Self> {
        if text.is_empty() || !text.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
        let digits = text.trim_start_matches('0');
        Some(Self {
            base_units: if digits.is_empty() {
                "0".into()
            } else {
                digits.into()
            },
        })
    }

    pub fn base_units(&self) -> &str {
        &self.base_units
    }
}

impl From<u64> for Amount {
    fn from(units: u64) -> Self {
        Self {
            base_units: units.to_string(),
        }
    }
}

/// Value moving from one address to another inside a transaction.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Transfer<X> {
    pub from: Address,
    pub to: Address,
    pub asset: Asset,
    pub amount: Amount,
    pub position: Position,
    pub ext: X,
}

/// A call to a program (Solana) or contract (EVM) inside a transaction.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Call<X> {
    pub program: Address,
    pub position: Position,
    pub ext: X,
}

/// A transaction as the chain recorded it. A failed transaction is still a transaction.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Transaction<T, X, C> {
    pub id: TxId,
    pub anchor: Anchor,
    /// Block time in Unix seconds, when the chain reports it.
    pub time: Option<i64>,
    pub succeeded: bool,
    /// The fee payer on Solana, the sender on EVM chains, then any other signers.
    pub signers: Vec<Address>,
    pub fee: Amount,
    pub transfers: Vec<Transfer<X>>,
    pub calls: Vec<Call<C>>,
    pub ext: T,
}

/// Every transfer in one block (ADR-053), and what the block says it was built on. The parent is
/// what lets a later block prove that the numbers between them hold nothing.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BlockTransfers<T, X, C> {
    /// The slot or block number.
    pub number: u64,
    pub hash: String,
    pub parent_number: u64,
    pub parent_hash: String,
    /// Block time in Unix seconds, when the chain reports it.
    pub time: Option<i64>,
    /// How many transactions the block holds, and how many of them failed.
    pub total: u64,
    pub failed: u64,
    /// The successful transactions that state a transfer, in the block's order.
    pub transactions: Vec<Transaction<T, X, C>>,
    /// Successful transactions that couldn't be decoded. None of their transfers is above.
    pub undecoded: Vec<Undecoded>,
    /// Successful transactions whose native balances changed by more than their transfers and fee
    /// explain: value moved with no transfer stated.
    pub unstated: u64,
    /// The decoder and its version. A version that reads more or differently is a new one.
    pub decoder: &'static str,
}

/// A transaction that couldn't be decoded, and why.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Undecoded {
    pub id: TxId,
    pub why: String,
}

/// An address's current state.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Account<X> {
    pub address: Address,
    /// Native balance; `None` when the address has never existed on chain.
    pub balance: Option<Amount>,
    pub ext: X,
}

/// A page through an address's history, newest first.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct Page {
    pub limit: u32,
    /// Continue after this transaction.
    pub before: Option<TxId>,
}

/// A value and the receipts it was read from. There is no way to make one without receipts.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Read<T> {
    value: T,
    receipts: Vec<Receipt>,
}

impl<T> Read<T> {
    /// Fails if there are no receipts, or one is for another chain or network than `adapter`.
    pub fn new<A: ChainAdapter + ?Sized>(
        adapter: &A,
        value: T,
        receipts: Vec<Receipt>,
    ) -> Result<Self, AdapterError> {
        if receipts.is_empty() {
            return Err(AdapterError::InvalidResponse(
                "a read without receipts".into(),
            ));
        }
        if let Some(r) = receipts
            .iter()
            .find(|r| r.chain != adapter.chain() || r.network != adapter.network())
        {
            return Err(AdapterError::InvalidResponse(format!(
                "a receipt from {} {} in a {} {} read",
                r.chain.as_str(),
                r.network,
                adapter.chain().as_str(),
                adapter.network()
            )));
        }
        Ok(Self { value, receipts })
    }

    pub fn value(&self) -> &T {
        &self.value
    }

    pub fn receipts(&self) -> &[Receipt] {
        &self.receipts
    }

    pub fn into_parts(self) -> (T, Vec<Receipt>) {
        (self.value, self.receipts)
    }
}

/// Why a read failed.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum AdapterError {
    /// The data couldn't be read now: pruned history, a provider gap, a timeout. A gap, never a pass.
    Unavailable(String),
    /// This chain or endpoint can't answer this question.
    Unsupported(&'static str),
    /// The response didn't have the shape the method promises.
    InvalidResponse(String),
    /// The response wasn't canonical JSON.
    Canonical(CanonicalError),
    /// The request never got an answer.
    Transport(String),
}

impl fmt::Display for AdapterError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            AdapterError::Unavailable(why) => write!(f, "unavailable: {why}"),
            AdapterError::Unsupported(what) => write!(f, "unsupported: {what}"),
            AdapterError::InvalidResponse(why) => write!(f, "invalid response: {why}"),
            AdapterError::Canonical(e) => write!(f, "response isn't canonical JSON: {e}"),
            AdapterError::Transport(why) => write!(f, "transport: {why}"),
        }
    }
}

impl std::error::Error for AdapterError {}

impl From<CanonicalError> for AdapterError {
    fn from(e: CanonicalError) -> Self {
        AdapterError::Canonical(e)
    }
}

/// A block's transfers with an adapter's extension types.
pub type BlockTransfersOf<A> = BlockTransfers<
    <A as ChainAdapter>::TransactionExt,
    <A as ChainAdapter>::TransferExt,
    <A as ChainAdapter>::CallExt,
>;

/// A transaction with an adapter's extension types.
pub type TransactionOf<A> = Transaction<
    <A as ChainAdapter>::TransactionExt,
    <A as ChainAdapter>::TransferExt,
    <A as ChainAdapter>::CallExt,
>;

/// What every chain implements.
pub trait ChainAdapter {
    /// Chain detail on a transaction: compute units on Solana, gas and nonce on EVM chains.
    type TransactionExt;
    /// Chain detail on a transfer: the token account on Solana, the log on EVM chains.
    type TransferExt;
    /// Chain detail on a call: instruction data on Solana, calldata on EVM chains.
    type CallExt;
    /// Chain detail on an account: the owner program on Solana, code on EVM chains.
    type AccountExt;

    fn chain(&self) -> ChainKind;

    /// The Solana cluster or EVM chain id every receipt from this adapter carries.
    fn network(&self) -> &str;

    /// One transaction; `None` when the chain has no record of it.
    fn transaction(
        &self,
        id: &TxId,
        finality: &str,
    ) -> impl Future<Output = Result<Read<Option<TransactionOf<Self>>>, AdapterError>>;

    /// Transactions involving an address, newest first.
    fn transactions_for(
        &self,
        address: &Address,
        page: &Page,
        finality: &str,
    ) -> impl Future<Output = Result<Read<Vec<TxId>>, AdapterError>>;

    fn account(
        &self,
        address: &Address,
        finality: &str,
    ) -> impl Future<Output = Result<Read<Account<Self::AccountExt>>, AdapterError>>;

    /// The newest block or slot at this finality.
    fn anchor(&self, finality: &str) -> impl Future<Output = Result<Read<Anchor>, AdapterError>>;
}
