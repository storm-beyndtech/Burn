//! Reading the chain. These are the only tools that add observed records, and the core writes
//! them: a receipt with the response as it arrived, and the transfers it shows.

use burn_chain_solana::Transport;
use burn_core::case::{CaseFolder, Written};
use burn_core::chain::{Address, Asset, ChainAdapter, Page, TxId};
use burn_core::receipt::{Json, Receipt};

use super::args::Args;
use super::{Outcome, ToolError};
use crate::server::Server;
use crate::value::{address, count, list, object, signature, text, untrusted};

/// The most transfers of one transaction in an answer. The case gets them all.
const SHOWN: usize = 100;

/// Saves the receipts and gives their digests.
fn save(folder: &CaseFolder, receipts: &[Receipt]) -> Result<Vec<String>, ToolError> {
    let mut digests = Vec::with_capacity(receipts.len());
    for receipt in receipts {
        folder.write_receipt(receipt)?;
        let digest = receipt.digest().map_err(|_| {
            ToolError::Failed("The chain's answer can't be put in canonical form.".into())
        })?;
        digests.push(format!("sha256:{}", digest.to_hex()));
    }
    Ok(digests)
}

fn cited(digests: &[String]) -> Json {
    list(digests.iter().map(|d| text(d)))
}

pub async fn transaction<T: Transport>(
    server: &mut Server<T>,
    args: &mut Args,
) -> Result<Outcome, ToolError> {
    let id = args.signature("signature")?;
    let folder = server.folder.clone();
    let finality = server.config.finality.clone();
    let read = server
        .chain()
        .await?
        .transaction(&TxId(id.clone()), &finality)
        .await?;
    let (tx, receipts) = read.into_parts();
    let digests = save(&folder, &receipts)?;
    let value = match (&tx, receipts.first()) {
        (Some(tx), Some(receipt)) => {
            let saved = !matches!(folder.write_transfers(tx, receipt)?, Written::Nothing);
            let transfers = tx.transfers.iter().take(SHOWN).map(|t| {
                let (asset, unit) = match &t.asset {
                    Asset::Native => (text("SOL"), "lamports"),
                    Asset::Token(mint) => (address(&mint.0), "base units"),
                };
                object([
                    ("from", address(&t.from.0)),
                    ("to", address(&t.to.0)),
                    ("asset", asset),
                    ("amount", text(t.amount.base_units())),
                    ("unit", text(unit)),
                ])
            });
            object([
                ("signature", signature(&tx.id.0)),
                ("found", Json::Bool(true)),
                ("succeeded", Json::Bool(tx.succeeded)),
                (
                    "error",
                    tx.ext.error.as_deref().map_or(Json::Null, untrusted),
                ),
                (
                    "unix_time",
                    tx.time.map_or(Json::Null, |t| Json::Number(t.to_string())),
                ),
                ("slot", Json::Number(tx.anchor.number.to_string())),
                ("signers", list(tx.signers.iter().map(|a| address(&a.0)))),
                ("fee_lamports", text(tx.fee.base_units())),
                ("transfers", list(transfers)),
                ("transfers_total", count(tx.transfers.len())),
                ("transfers_saved", Json::Bool(saved)),
                ("receipts", cited(&digests)),
            ])
        }
        _ => object([
            ("signature", text(&id)),
            ("found", Json::Bool(false)),
            ("receipts", cited(&digests)),
        ]),
    };
    Ok(Outcome {
        value,
        receipts: digests,
        read_chain: true,
        ..Outcome::default()
    })
}

pub async fn history<T: Transport>(
    server: &mut Server<T>,
    args: &mut Args,
) -> Result<Outcome, ToolError> {
    let who = args.address("address")?;
    let limit = args.number("limit", 20, 1..=1000)?;
    let before = args.maybe_signature("before")?.map(TxId);
    let folder = server.folder.clone();
    let finality = server.config.finality.clone();
    let page = Page {
        limit: u32::try_from(limit).unwrap_or(1000),
        before,
    };
    let read = server
        .chain()
        .await?
        .transactions_for(&Address(who.clone()), &page, &finality)
        .await?;
    let (ids, receipts) = read.into_parts();
    let digests = save(&folder, &receipts)?;
    Ok(Outcome {
        value: object([
            ("address", text(&who)),
            ("signatures", list(ids.iter().map(|id| signature(&id.0)))),
            // A full page may not be the end; a short one is, as far as this endpoint keeps.
            ("may_have_more", Json::Bool(ids.len() >= limit)),
            ("receipts", cited(&digests)),
        ]),
        receipts: digests,
        read_chain: true,
        ..Outcome::default()
    })
}

pub async fn account<T: Transport>(
    server: &mut Server<T>,
    args: &mut Args,
) -> Result<Outcome, ToolError> {
    let who = args.address("address")?;
    let folder = server.folder.clone();
    let finality = server.config.finality.clone();
    let read = server
        .chain()
        .await?
        .account(&Address(who.clone()), &finality)
        .await?;
    let (account, receipts) = read.into_parts();
    let digests = save(&folder, &receipts)?;
    let balance = account.balance.as_ref();
    Ok(Outcome {
        value: object([
            ("address", text(&who)),
            ("exists", Json::Bool(balance.is_some())),
            (
                "lamports",
                balance.map_or(Json::Null, |b| text(b.base_units())),
            ),
            (
                "owner",
                account
                    .ext
                    .owner
                    .as_ref()
                    .map_or(Json::Null, |o| address(&o.0)),
            ),
            ("executable", Json::Bool(account.ext.executable)),
            ("receipts", cited(&digests)),
        ]),
        receipts: digests,
        read_chain: true,
        ..Outcome::default()
    })
}
