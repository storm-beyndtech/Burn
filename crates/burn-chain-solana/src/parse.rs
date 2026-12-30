//! Reading `jsonParsed` responses into the shared shapes. Nothing is guessed: a field the
//! response must have and doesn't is an [`AdapterError::InvalidResponse`].

use std::collections::BTreeMap;

use burn_core::chain::{
    Account, AdapterError, Address, Amount, Asset, BlockTransfers, Call, Position, Transaction,
    Transfer, TxId, Undecoded,
};
use burn_core::receipt::{Anchor, Json};

/// Solana detail on a transaction.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SolanaTransaction {
    /// `legacy`, or the version number: `0`, `1`.
    pub version: String,
    /// Why the transaction failed, as the canonical JSON of `meta.err`; `None` when it succeeded.
    pub error: Option<String>,
    pub compute_units: Option<u64>,
}

/// Solana detail on a transfer.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SolanaTransfer {
    /// The instruction that moved it: `transfer`, `transferChecked`, `createAccount`, …
    pub instruction: String,
    /// For a token transfer, the token accounts it moved between. `from` and `to` are their
    /// owners when the response names them, and the token accounts themselves when it doesn't.
    pub source_account: Option<Address>,
    pub destination_account: Option<Address>,
}

/// Solana detail on a call.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SolanaCall {
    /// The instruction type when the node parsed it, such as `transferChecked`.
    pub instruction: Option<String>,
    /// The instruction data in base58 when the node didn't parse it.
    pub data: Option<String>,
}

/// Solana detail on an account.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct SolanaAccount {
    /// The program that owns the account.
    pub owner: Option<Address>,
    pub executable: bool,
    /// Data length in bytes.
    pub space: Option<u64>,
}

pub type SolanaTx = Transaction<SolanaTransaction, SolanaTransfer, SolanaCall>;
pub type SolanaBlock = BlockTransfers<SolanaTransaction, SolanaTransfer, SolanaCall>;

fn bad(what: impl Into<String>) -> AdapterError {
    AdapterError::InvalidResponse(what.into())
}

pub(crate) fn object<'a>(
    value: &'a Json,
    what: &str,
) -> Result<&'a BTreeMap<String, Json>, AdapterError> {
    match value {
        Json::Object(fields) => Ok(fields),
        _ => Err(bad(format!("{what} isn't an object"))),
    }
}

pub(crate) fn field<'a>(
    fields: &'a BTreeMap<String, Json>,
    name: &str,
) -> Result<&'a Json, AdapterError> {
    fields.get(name).ok_or_else(|| bad(format!("no `{name}`")))
}

pub(crate) fn text(value: &Json, what: &str) -> Result<String, AdapterError> {
    match value {
        Json::String(s) => Ok(s.clone()),
        _ => Err(bad(format!("`{what}` isn't a string"))),
    }
}

pub(crate) fn unsigned(value: &Json, what: &str) -> Result<u64, AdapterError> {
    match value {
        Json::Number(n) => n
            .parse()
            .map_err(|_| bad(format!("`{what}` isn't a whole number"))),
        _ => Err(bad(format!("`{what}` isn't a number"))),
    }
}

fn optional<T>(
    value: Option<&Json>,
    read: impl FnOnce(&Json) -> Result<T, AdapterError>,
) -> Result<Option<T>, AdapterError> {
    match value {
        None | Some(Json::Null) => Ok(None),
        Some(v) => read(v).map(Some),
    }
}

/// An amount in base units, from a JSON number (lamports) or string (token amounts).
fn amount(value: &Json, what: &str) -> Result<Amount, AdapterError> {
    let digits = match value {
        Json::Number(n) | Json::String(n) => n,
        _ => return Err(bad(format!("`{what}` isn't an amount"))),
    };
    Amount::from_base_units(digits).ok_or_else(|| bad(format!("`{what}` isn't a whole amount")))
}

fn array<'a>(value: &'a Json, what: &str) -> Result<&'a [Json], AdapterError> {
    match value {
        Json::Array(items) => Ok(items),
        _ => Err(bad(format!("`{what}` isn't an array"))),
    }
}

/// What a token account holds and who owns it, from the transaction's token balances.
struct TokenAccount {
    mint: String,
    owner: Option<String>,
}

/// One `getTransaction` result (`jsonParsed`, transaction versions up to 1).
pub(crate) fn transaction(result: &Json) -> Result<SolanaTx, AdapterError> {
    let tx = object(result, "the transaction")?;
    let slot = unsigned(field(tx, "slot")?, "slot")?;
    decode(tx, slot, block_time(tx)?)
}

/// A response's `blockTime`, in Unix seconds, when the node reports it.
pub(crate) fn block_time(fields: &BTreeMap<String, Json>) -> Result<Option<i64>, AdapterError> {
    optional(fields.get("blockTime"), |v| match v {
        Json::Number(n) => n.parse().map_err(|_| bad("`blockTime` isn't whole")),
        _ => Err(bad("`blockTime` isn't a number")),
    })
}

/// A transaction's first signature, which is its id.
fn signature(tx: &BTreeMap<String, Json>) -> Result<TxId, AdapterError> {
    let body = object(field(tx, "transaction")?, "transaction")?;
    match array(field(body, "signatures")?, "signatures")?.first() {
        Some(sig) => Ok(TxId(text(sig, "signatures")?)),
        None => Err(bad("a transaction without a signature")),
    }
}

/// One transaction as `getTransaction` and `getBlock` both give it. A block states the slot and
/// time once, for all of its transactions.
fn decode(
    tx: &BTreeMap<String, Json>,
    slot: u64,
    time: Option<i64>,
) -> Result<SolanaTx, AdapterError> {
    let meta = object(field(tx, "meta")?, "meta")?;
    let body = object(field(tx, "transaction")?, "transaction")?;
    let message = object(field(body, "message")?, "message")?;

    let id = signature(tx)?;
    let version = match field(tx, "version")? {
        Json::String(s) => s.clone(),
        Json::Number(n) => n.clone(),
        _ => return Err(bad("`version` isn't a version")),
    };
    let error = optional(meta.get("err"), |v| Ok(v.to_canonical()))?;
    let succeeded = error.is_none();
    let fee = amount(field(meta, "fee")?, "fee")?;
    let compute_units = optional(meta.get("computeUnitsConsumed"), |v| {
        unsigned(v, "computeUnitsConsumed")
    })?;

    let keys = array(field(message, "accountKeys")?, "accountKeys")?
        .iter()
        .map(|key| {
            let key = object(key, "an account key")?;
            let signer = matches!(key.get("signer"), Some(Json::Bool(true)));
            Ok((text(field(key, "pubkey")?, "pubkey")?, signer))
        })
        .collect::<Result<Vec<_>, AdapterError>>()?;
    let signers = keys
        .iter()
        .filter(|(_, signer)| *signer)
        .map(|(key, _)| Address(key.clone()))
        .collect();

    let mut token_accounts: BTreeMap<String, TokenAccount> = BTreeMap::new();
    for list in ["preTokenBalances", "postTokenBalances"] {
        let Some(Json::Array(balances)) = meta.get(list) else {
            continue;
        };
        for balance in balances {
            let balance = object(balance, list)?;
            let index = unsigned(field(balance, "accountIndex")?, "accountIndex")?;
            let Some((account, _)) = usize::try_from(index).ok().and_then(|i| keys.get(i)) else {
                return Err(bad(format!(
                    "{list} names account {index}, which isn't there"
                )));
            };
            let mint = text(field(balance, "mint")?, "mint")?;
            let owner = optional(balance.get("owner"), |v| text(v, "owner"))?;
            token_accounts.insert(account.clone(), TokenAccount { mint, owner });
        }
    }

    // Top-level instruction i sits at [i]; the j-th instruction it ran inside sits at [i, j].
    let mut instructions: Vec<(Position, &Json)> = Vec::new();
    let top = array(field(message, "instructions")?, "instructions")?;
    let mut inner: BTreeMap<u64, &[Json]> = BTreeMap::new();
    if let Some(Json::Array(groups)) = meta.get("innerInstructions") {
        for group in groups {
            let group = object(group, "innerInstructions")?;
            let index = unsigned(field(group, "index")?, "index")?;
            inner.insert(index, array(field(group, "instructions")?, "instructions")?);
        }
    }
    for (i, ix) in top.iter().enumerate() {
        let i = u32::try_from(i).map_err(|_| bad("too many instructions"))?;
        instructions.push((Position(vec![i]), ix));
        for (j, ix) in inner
            .get(&u64::from(i))
            .copied()
            .unwrap_or(&[])
            .iter()
            .enumerate()
        {
            let j = u32::try_from(j).map_err(|_| bad("too many inner instructions"))?;
            instructions.push((Position(vec![i, j]), ix));
        }
    }

    // An account opened and closed inside the transaction is in no balance list. The instruction
    // that opened it names its mint.
    let mut opened: BTreeMap<String, String> = BTreeMap::new();
    for (_, ix) in &instructions {
        if let Some(Json::Object(parsed)) = object(ix, "an instruction")?.get("parsed")
            && let Some(Json::String(kind)) = parsed.get("type")
            && kind.starts_with("initializeAccount")
            && let Some(Json::Object(info)) = parsed.get("info")
            && let (Some(Json::String(account)), Some(Json::String(mint))) =
                (info.get("account"), info.get("mint"))
        {
            opened.insert(account.clone(), mint.clone());
        }
    }

    let mut calls = Vec::new();
    let mut transfers = Vec::new();
    for (position, ix) in instructions {
        let ix = object(ix, "an instruction")?;
        let program = Address(text(field(ix, "programId")?, "programId")?);
        let parsed = match ix.get("parsed") {
            Some(Json::Object(parsed)) => Some(parsed),
            _ => None,
        };
        let kind = parsed
            .map(|p| optional(p.get("type"), |v| text(v, "type")))
            .transpose()?
            .flatten();
        let data = optional(ix.get("data"), |v| text(v, "data"))?;
        // A failed transaction moved nothing: its instructions are kept as calls, never as
        // transfers (the case format reads a failed transaction as no funds moved).
        if succeeded
            && let (Some(parsed), Some(kind)) = (parsed, &kind)
            && let Json::String(name) = field(ix, "program").unwrap_or(&Json::Null)
            && let Some(transfer) =
                read_transfer(name, kind, parsed, &position, &token_accounts, &opened)?
        {
            transfers.push(transfer);
        }
        calls.push(Call {
            program,
            position,
            ext: SolanaCall {
                instruction: kind,
                data,
            },
        });
    }

    Ok(Transaction {
        id,
        anchor: Anchor {
            number: slot,
            hash: None,
        },
        time,
        succeeded,
        signers,
        fee,
        transfers,
        calls,
        ext: SolanaTransaction {
            version,
            error,
            compute_units,
        },
    })
}

/// The transfer a parsed instruction makes, if it moves value with a stated amount.
fn read_transfer(
    program: &str,
    kind: &str,
    parsed: &BTreeMap<String, Json>,
    position: &Position,
    token_accounts: &BTreeMap<String, TokenAccount>,
    opened: &BTreeMap<String, String>,
) -> Result<Option<Transfer<SolanaTransfer>>, AdapterError> {
    let info = object(field(parsed, "info")?, "info")?;
    let address = |name: &str| text(field(info, name)?, name);
    let transfer = match (program, kind) {
        ("system", "transfer" | "transferWithSeed") => Transfer {
            from: Address(address("source")?),
            to: Address(address("destination")?),
            asset: Asset::Native,
            amount: amount(field(info, "lamports")?, "lamports")?,
            position: position.clone(),
            ext: SolanaTransfer {
                instruction: kind.into(),
                source_account: None,
                destination_account: None,
            },
        },
        ("system", "createAccount" | "createAccountWithSeed") => Transfer {
            from: Address(address("source")?),
            to: Address(address("newAccount")?),
            asset: Asset::Native,
            amount: amount(field(info, "lamports")?, "lamports")?,
            position: position.clone(),
            ext: SolanaTransfer {
                instruction: kind.into(),
                source_account: None,
                destination_account: None,
            },
        },
        ("spl-token" | "spl-token-2022", "transfer" | "transferChecked") => {
            let source = address("source")?;
            let destination = address("destination")?;
            let (mint, units) = if kind == "transferChecked" {
                let token_amount = object(field(info, "tokenAmount")?, "tokenAmount")?;
                (address("mint")?, field(token_amount, "amount")?)
            } else {
                let mint = token_accounts
                    .get(&source)
                    .or_else(|| token_accounts.get(&destination))
                    .map(|account| &account.mint)
                    .or_else(|| opened.get(&source))
                    .or_else(|| opened.get(&destination))
                    .cloned()
                    .ok_or_else(|| bad(format!("no mint for token account {source}")))?;
                (mint, field(info, "amount")?)
            };
            let owner = |account: &str| {
                token_accounts
                    .get(account)
                    .and_then(|a| a.owner.clone())
                    .unwrap_or_else(|| account.to_string())
            };
            Transfer {
                from: Address(owner(&source)),
                to: Address(owner(&destination)),
                asset: Asset::Token(Address(mint)),
                amount: amount(units, "amount")?,
                position: position.clone(),
                ext: SolanaTransfer {
                    instruction: kind.into(),
                    source_account: Some(Address(source)),
                    destination_account: Some(Address(destination)),
                },
            }
        }
        _ => return Ok(None),
    };
    Ok(Some(transfer))
}

/// The decoder's name and version, which a window's blocks carry (ADR-053). Reading more kinds of
/// transfer, or reading one differently, is a new version.
pub const DECODER: &str = "burn-solana/1";

/// Wrapped SOL: moving it moves the lamports under it between the two token accounts.
const WRAPPED_SOL: &str = "So11111111111111111111111111111111111111112";

/// One `getBlock` result (`jsonParsed`, `transactionDetails: full`).
pub(crate) fn block(slot: u64, result: &Json) -> Result<SolanaBlock, AdapterError> {
    let block = object(result, "the block")?;
    let time = block_time(block)?;
    let parent_number = unsigned(field(block, "parentSlot")?, "parentSlot")?;
    if parent_number >= slot && slot != 0 {
        return Err(bad(format!(
            "block {slot} names {parent_number} as its parent"
        )));
    }
    let entries = array(field(block, "transactions")?, "transactions")?;
    let mut read = SolanaBlock {
        number: slot,
        hash: text(field(block, "blockhash")?, "blockhash")?,
        parent_number,
        parent_hash: text(field(block, "previousBlockhash")?, "previousBlockhash")?,
        time,
        total: entries.len() as u64,
        failed: 0,
        transactions: Vec::new(),
        undecoded: Vec::new(),
        unstated: 0,
        decoder: DECODER,
    };
    for entry in entries {
        // A transaction with no signature or no outcome can't be listed or counted: the response
        // isn't a block.
        let tx = object(entry, "a transaction")?;
        let id = signature(tx)?;
        let meta = object(field(tx, "meta")?, "meta")?;
        if !matches!(meta.get("err"), None | Some(Json::Null)) {
            read.failed += 1;
            continue;
        }
        let decoded = decode(tx, slot, time).and_then(|decoded| {
            let unstated = moves_unstated(&decoded, tx)?;
            Ok((decoded, unstated))
        });
        match decoded {
            Ok((decoded, unstated)) => {
                read.unstated += u64::from(unstated);
                if !decoded.transfers.is_empty() {
                    read.transactions.push(decoded);
                }
            }
            Err(e) => read.undecoded.push(Undecoded {
                id,
                why: e.to_string(),
            }),
        }
    }
    Ok(read)
}

/// Whether any account's lamports changed by something other than the transaction's stated
/// transfers and its fee.
fn moves_unstated(tx: &SolanaTx, entry: &BTreeMap<String, Json>) -> Result<bool, AdapterError> {
    let meta = object(field(entry, "meta")?, "meta")?;
    let body = object(field(entry, "transaction")?, "transaction")?;
    let message = object(field(body, "message")?, "message")?;
    let keys = array(field(message, "accountKeys")?, "accountKeys")?;
    let before = array(field(meta, "preBalances")?, "preBalances")?;
    let after = array(field(meta, "postBalances")?, "postBalances")?;
    if keys.len() != before.len() || keys.len() != after.len() {
        return Err(bad("the balances don't match the accounts"));
    }
    let lamports = |amount: &Amount| {
        amount
            .base_units()
            .parse::<i128>()
            .map_err(|_| bad("an amount of lamports is too large"))
    };
    let mut left: BTreeMap<String, i128> = BTreeMap::new();
    for (i, key) in keys.iter().enumerate() {
        let key = text(field(object(key, "an account key")?, "pubkey")?, "pubkey")?;
        let change = i128::from(unsigned(&after[i], "postBalances")?)
            - i128::from(unsigned(&before[i], "preBalances")?);
        let fee = if i == 0 { lamports(&tx.fee)? } else { 0 };
        left.insert(key, change + fee);
    }
    for transfer in &tx.transfers {
        let (from, to) = match (&transfer.asset, &transfer.ext) {
            (Asset::Native, _) => (&transfer.from, &transfer.to),
            (
                Asset::Token(mint),
                SolanaTransfer {
                    source_account: Some(from),
                    destination_account: Some(to),
                    ..
                },
            ) if mint.0 == WRAPPED_SOL => (from, to),
            _ => continue,
        };
        let amount = lamports(&transfer.amount)?;
        *left.entry(from.0.clone()).or_default() += amount;
        *left.entry(to.0.clone()).or_default() -= amount;
    }
    Ok(left.values().any(|&change| change != 0))
}

/// One `getAccountInfo` value; `null` is an address with no account.
pub(crate) fn account(
    address: &Address,
    value: &Json,
) -> Result<Account<SolanaAccount>, AdapterError> {
    if *value == Json::Null {
        return Ok(Account {
            address: address.clone(),
            balance: None,
            ext: SolanaAccount::default(),
        });
    }
    let value = object(value, "the account")?;
    Ok(Account {
        address: address.clone(),
        balance: Some(amount(field(value, "lamports")?, "lamports")?),
        ext: SolanaAccount {
            owner: Some(Address(text(field(value, "owner")?, "owner")?)),
            executable: matches!(field(value, "executable")?, Json::Bool(true)),
            space: optional(value.get("space"), |v| unsigned(v, "space"))?,
        },
    })
}
