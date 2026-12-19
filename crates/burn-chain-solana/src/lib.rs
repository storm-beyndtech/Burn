//! The Solana adapter (ADR-025): reads over JSON-RPC to an endpoint the user supplies, each
//! returned with the receipts it was read from. Transactions are read `jsonParsed`, up to
//! transaction version 1.
//!
//! The adapter builds requests and reads responses; a [`Transport`] carries the bytes.

mod parse;
mod time;
pub mod transport;

use std::collections::BTreeMap;

use burn_core::cache::{CacheError, CachePolicy, ReceiptCache, Request};
use burn_core::chain::{
    Account, AdapterError, Address, ChainAdapter, Page, Read, TransactionOf, TxId,
};
use burn_core::receipt::{Anchor, ChainKind, Json, Receipt, parse};

pub use parse::{SolanaAccount, SolanaCall, SolanaTransaction, SolanaTransfer, SolanaTx};
pub use transport::{Recorded, Transport};

use parse::{field, object, text, unsigned};

/// The newest transaction version this adapter reads. A newer one is reported as unsupported,
/// never read in part.
pub const MAX_TRANSACTION_VERSION: u64 = 1;

/// A block's place in the chain.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Block {
    pub slot: u64,
    pub hash: String,
    pub parent_slot: u64,
    /// The block height, when the node reports it.
    pub height: Option<u64>,
    /// Block time in Unix seconds, when the node reports it.
    pub time: Option<i64>,
}

/// Reads Solana through a [`Transport`].
#[derive(Debug, Clone)]
pub struct SolanaAdapter<T> {
    transport: T,
    network: String,
    clock: fn() -> String,
    cache: Option<(ReceiptCache, CachePolicy)>,
}

impl<T: Transport> SolanaAdapter<T> {
    /// `network` is the cluster every receipt names, such as `mainnet-beta`.
    pub fn new(transport: T, network: impl Into<String>) -> Self {
        Self {
            transport,
            network: network.into(),
            clock: time::now_utc,
            cache: None,
        }
    }

    /// Sets what stamps each receipt's `fetched_at` (RFC 3339, UTC).
    pub fn with_clock(mut self, clock: fn() -> String) -> Self {
        self.clock = clock;
        self
    }

    /// The transport the adapter reads through.
    pub fn transport(&self) -> &T {
        &self.transport
    }

    /// Reads through a receipt cache (ADR-025). A cached answer comes back as the receipt first
    /// read, with its own `fetched_at`; only answers with a `result` are cached, never an error.
    /// `burn verify` uses [`CachePolicy::Bypass`], so it always reads the chain again.
    pub fn with_cache(mut self, cache: ReceiptCache, policy: CachePolicy) -> Self {
        self.cache = Some((cache, policy));
        self
    }

    /// One block's hash, parent and time, without its transactions.
    pub async fn block(&self, slot: u64, finality: &str) -> Result<Read<Block>, AdapterError> {
        let config = config(
            finality,
            [
                ("encoding", Json::String("json".into())),
                ("transactionDetails", Json::String("none".into())),
                ("rewards", Json::Bool(false)),
                (
                    "maxSupportedTransactionVersion",
                    number(MAX_TRANSACTION_VERSION),
                ),
            ],
        )?;
        let (mut receipt, result) = self
            .call("getBlock", vec![number(slot), config], finality)
            .await?;
        let fields = object(&result, "the block")?;
        let optional = |name: &str| match fields.get(name) {
            None | Some(Json::Null) => Ok(None),
            Some(v) => unsigned(v, name).map(Some),
        };
        let block = Block {
            slot,
            hash: text(field(fields, "blockhash")?, "blockhash")?,
            parent_slot: unsigned(field(fields, "parentSlot")?, "parentSlot")?,
            height: optional("blockHeight")?,
            time: optional("blockTime")?
                .map(|t| i64::try_from(t).map_err(|_| bad("`blockTime` is out of range")))
                .transpose()?,
        };
        receipt.anchor = Some(Anchor {
            number: slot,
            hash: Some(block.hash.clone()),
        });
        Read::new(self, block, vec![receipt])
    }

    /// Sends one request, or answers it from the cache, and returns its receipt and the
    /// response's `result`.
    async fn call(
        &self,
        method: &str,
        params: Vec<Json>,
        finality: &str,
    ) -> Result<(Receipt, Json), AdapterError> {
        let params = Json::Array(params);
        let request = Request {
            chain: ChainKind::Solana,
            network: self.network.clone(),
            method: method.into(),
            params: params.to_canonical(),
            finality: finality.into(),
        };
        let receipt = match &self.cache {
            None => self.read(&request, &params).await?,
            Some((cache, policy)) => {
                cache
                    .fetch(&request, *policy, || self.read(&request, &params))
                    .await
                    .map_err(|e| match e {
                        CacheError::Fetch(e) => e,
                        CacheError::Request(e) => AdapterError::Canonical(e),
                        CacheError::WrongReceipt => {
                            bad("the cache returned another request's receipt")
                        }
                        CacheError::Io(e) => AdapterError::Transport(format!("receipt cache: {e}")),
                    })?
                    .receipt
            }
        };
        let result = result_of(&receipt.raw)?;
        Ok((receipt, result))
    }

    /// Reads the chain: one request through the transport, checked before it becomes a receipt.
    async fn read(&self, request: &Request, params: &Json) -> Result<Receipt, AdapterError> {
        let body = Json::Object(BTreeMap::from([
            ("id".into(), Json::Number("1".into())),
            ("jsonrpc".into(), Json::String("2.0".into())),
            ("method".into(), Json::String(request.method.clone())),
            ("params".into(), params.clone()),
        ]))
        .to_canonical();
        let raw = self
            .transport
            .post(body.as_bytes())
            .await
            .map_err(AdapterError::Transport)?;
        result_of(&raw)?;
        Ok(Receipt {
            chain: request.chain,
            network: request.network.clone(),
            method: request.method.clone(),
            params: request.params.clone(),
            finality: request.finality.clone(),
            anchor: None,
            fetched_at: (self.clock)(),
            raw,
        })
    }
}

impl<T: Transport> ChainAdapter for SolanaAdapter<T> {
    type TransactionExt = SolanaTransaction;
    type TransferExt = SolanaTransfer;
    type CallExt = SolanaCall;
    type AccountExt = SolanaAccount;

    fn chain(&self) -> ChainKind {
        ChainKind::Solana
    }

    fn network(&self) -> &str {
        &self.network
    }

    async fn transaction(
        &self,
        id: &TxId,
        finality: &str,
    ) -> Result<Read<Option<TransactionOf<Self>>>, AdapterError> {
        let config = config(
            finality,
            [
                ("encoding", Json::String("jsonParsed".into())),
                (
                    "maxSupportedTransactionVersion",
                    number(MAX_TRANSACTION_VERSION),
                ),
            ],
        )?;
        let (mut receipt, result) = self
            .call(
                "getTransaction",
                vec![Json::String(id.0.clone()), config],
                finality,
            )
            .await?;
        if result == Json::Null {
            return Read::new(self, None, vec![receipt]);
        }
        let tx = parse::transaction(&result)?;
        if tx.id != *id {
            return Err(bad(format!("asked for {}, got {}", id.0, tx.id.0)));
        }
        receipt.anchor = Some(tx.anchor.clone());
        Read::new(self, Some(tx), vec![receipt])
    }

    async fn transactions_for(
        &self,
        address: &Address,
        page: &Page,
        finality: &str,
    ) -> Result<Read<Vec<TxId>>, AdapterError> {
        let mut options = Vec::new();
        if page.limit > 0 {
            options.push(("limit", number(u64::from(page.limit))));
        }
        if let Some(before) = &page.before {
            options.push(("before", Json::String(before.0.clone())));
        }
        let config = config(finality, options)?;
        let (receipt, result) = self
            .call(
                "getSignaturesForAddress",
                vec![Json::String(address.0.clone()), config],
                finality,
            )
            .await?;
        let Json::Array(entries) = result else {
            return Err(bad("the signatures aren't a list"));
        };
        let ids = entries
            .iter()
            .map(|entry| {
                let entry = object(entry, "a signature entry")?;
                Ok(TxId(text(field(entry, "signature")?, "signature")?))
            })
            .collect::<Result<Vec<_>, AdapterError>>()?;
        Read::new(self, ids, vec![receipt])
    }

    async fn account(
        &self,
        address: &Address,
        finality: &str,
    ) -> Result<Read<Account<SolanaAccount>>, AdapterError> {
        // The balance, owner and size, not the data: a zero-length slice keeps the read small.
        let slice = Json::Object(BTreeMap::from([
            ("length".into(), number(0)),
            ("offset".into(), number(0)),
        ]));
        let config = config(
            finality,
            [
                ("encoding", Json::String("base64".into())),
                ("dataSlice", slice),
            ],
        )?;
        let (mut receipt, result) = self
            .call(
                "getAccountInfo",
                vec![Json::String(address.0.clone()), config],
                finality,
            )
            .await?;
        let result = object(&result, "the account result")?;
        let context = object(field(result, "context")?, "context")?;
        receipt.anchor = Some(Anchor {
            number: unsigned(field(context, "slot")?, "slot")?,
            hash: None,
        });
        let account = parse::account(address, field(result, "value")?)?;
        Read::new(self, account, vec![receipt])
    }

    /// The newest slot at this finality, with its block hash: two reads, two receipts.
    async fn anchor(&self, finality: &str) -> Result<Read<Anchor>, AdapterError> {
        let (mut slot_receipt, result) = self
            .call("getSlot", vec![config(finality, [])?], finality)
            .await?;
        let slot = unsigned(&result, "slot")?;
        slot_receipt.anchor = Some(Anchor {
            number: slot,
            hash: None,
        });
        let (block, mut receipts) = self.block(slot, finality).await?.into_parts();
        receipts.insert(0, slot_receipt);
        let anchor = Anchor {
            number: slot,
            hash: Some(block.hash),
        };
        Read::new(self, anchor, receipts)
    }
}

/// The `result` of a JSON-RPC response, or its error.
fn result_of(raw: &[u8]) -> Result<Json, AdapterError> {
    let Json::Object(mut response) = parse(raw)? else {
        return Err(bad("the response isn't a JSON-RPC object"));
    };
    if let Some(error) = response.get("error") {
        return Err(rpc_error(error));
    }
    response
        .remove("result")
        .ok_or_else(|| bad("the response has neither `result` nor `error`"))
}

fn bad(what: impl Into<String>) -> AdapterError {
    AdapterError::InvalidResponse(what.into())
}

fn number(n: u64) -> Json {
    Json::Number(n.to_string())
}

/// The request's options object: its commitment and the given fields. Only `finalized` and
/// `confirmed` are read; `processed` data can still be rolled back.
fn config<'a>(
    finality: &str,
    fields: impl IntoIterator<Item = (&'a str, Json)>,
) -> Result<Json, AdapterError> {
    if finality != "finalized" && finality != "confirmed" {
        return Err(AdapterError::Unsupported(
            "a finality other than finalized or confirmed",
        ));
    }
    let mut config: BTreeMap<String, Json> = fields
        .into_iter()
        .map(|(name, value)| (name.to_string(), value))
        .collect();
    config.insert("commitment".into(), Json::String(finality.into()));
    Ok(Json::Object(config))
}

/// A JSON-RPC error. Data the node can't serve now is a gap (`Unavailable`), never a pass.
fn rpc_error(error: &Json) -> AdapterError {
    let (code, message) = match error {
        Json::Object(fields) => (
            match fields.get("code") {
                Some(Json::Number(n)) => n.clone(),
                _ => "?".into(),
            },
            match fields.get("message") {
                Some(Json::String(m)) => m.clone(),
                _ => String::new(),
            },
        ),
        _ => ("?".into(), String::new()),
    };
    let described = format!("JSON-RPC {code}: {message}");
    match code.as_str() {
        // Block not available, node unhealthy, slot skipped, missing from long-term storage,
        // transaction history not available, block status not yet available, minimum context
        // slot not reached, and (Agave 4.0) a `before` or `until` signature the node can't find,
        // which is history it can't page through.
        "-32004" | "-32005" | "-32007" | "-32009" | "-32011" | "-32014" | "-32016" | "-32020" => {
            AdapterError::Unavailable(described)
        }
        "-32015" => AdapterError::Unsupported("a transaction version newer than 1"),
        // Method not found. Agave 5.0 plans to stop serving most read methods on Agave nodes and
        // leave them to the RPC 2.0 stack, so a node may no longer answer a read Burn needs.
        "-32601" => AdapterError::Unsupported(
            "a method this endpoint doesn't serve: use an endpoint that serves RPC 2.0 reads",
        ),
        _ => AdapterError::InvalidResponse(described),
    }
}
