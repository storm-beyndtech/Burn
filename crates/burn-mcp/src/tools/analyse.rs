//! Working things out from the transfers the case holds. What comes back is derived, and says what
//! it can't show.

use std::collections::{BTreeMap, BTreeSet};

use burn_chain_solana::Transport;
use burn_core::receipt::Json;

use super::args::Args;
use super::transfers::{self as tables, Row};
use super::{Outcome, ToolError};
use crate::server::Server;
use crate::value::{address, count, digest, list, object, signature, text, time};

/// The most senders in an answer.
const SHOWN: usize = 50;
/// A wallet that pays this many others in the case is a likely service, as in the crew view
/// (ADR-045).
const SERVICE_PAYS: usize = 25;

const ONLY_THE_CASE: &str =
    "This only covers the transfers the case holds. A sender that isn't here may still exist.";

#[derive(Default)]
struct Sender<'a> {
    transfers: usize,
    lamports: u128,
    tokens: BTreeSet<&'a str>,
    /// The earliest, as the rows come in time order.
    first: Option<&'a Row>,
}

fn pays(rows: &[Row]) -> BTreeMap<&str, BTreeSet<&str>> {
    let mut pays: BTreeMap<&str, BTreeSet<&str>> = BTreeMap::new();
    for row in rows.iter().filter(|r| r.from != r.to) {
        pays.entry(&row.from).or_default().insert(&row.to);
    }
    pays
}

/// Zero-value transfers are left out: anyone can send one to any address.
fn moved_something(row: &Row) -> bool {
    [&row.lamports, &row.units]
        .iter()
        .any(|a| a.bytes().any(|b| (b'1'..=b'9').contains(&b)))
}

pub fn funders<T: Transport>(server: &Server<T>, args: &mut Args) -> Result<Outcome, ToolError> {
    let who = args.address("address")?;
    let before = args.maybe_time("before")?;
    let tables = tables::read(&server.config.case)?;
    let pays = pays(&tables.rows);
    let mut order = Vec::new();
    let mut senders: BTreeMap<&str, Sender> = BTreeMap::new();
    let mut undated = 0;
    for row in tables
        .rows
        .iter()
        .filter(|r| r.to == who && r.from != who && moved_something(r))
    {
        let when = row.when();
        if when.is_none() {
            undated += 1;
        }
        if let Some(before) = &before
            && when.is_none_or(|w| w > *before)
        {
            continue;
        }
        let sender = senders.entry(&row.from).or_insert_with(|| {
            order.push(row.from.as_str());
            Sender::default()
        });
        sender.transfers += 1;
        sender.lamports = sender
            .lamports
            .saturating_add(row.lamports.parse().unwrap_or(0));
        if !row.token.is_empty() {
            sender.tokens.insert(&row.token);
        }
        sender.first.get_or_insert(row);
    }
    let mut receipts = BTreeSet::new();
    let items: Vec<_> = order
        .iter()
        .take(SHOWN)
        .filter_map(|from| {
            let sender = senders.get(from)?;
            let first = sender.first?;
            receipts.insert(first.receipt.clone());
            let paid = pays.get(from).map_or(0, BTreeSet::len);
            Some(object([
                ("from", address(from)),
                ("transfers", count(sender.transfers)),
                ("lamports", text(&sender.lamports.to_string())),
                (
                    "tokens",
                    list(sender.tokens.iter().take(20).map(|t| address(t))),
                ),
                ("first_time", time(&first.time)),
                ("first_signature", signature(&first.signature)),
                ("first_receipt", digest(&first.receipt)),
                ("wallets_it_pays", count(paid)),
                ("likely_service", Json::Bool(paid >= SERVICE_PAYS)),
            ]))
        })
        .collect();
    Ok(Outcome {
        value: object([
            ("address", text(&who)),
            ("tier", text("derived")),
            ("senders", list(items)),
            ("senders_total", count(order.len())),
            ("undated_transfers", count(undated)),
            ("limits", text(ONLY_THE_CASE)),
        ]),
        receipts: receipts.into_iter().collect(),
        ..Outcome::default()
    })
}

pub fn common_funders<T: Transport>(
    server: &Server<T>,
    args: &mut Args,
) -> Result<Outcome, ToolError> {
    let asked = args.addresses("addresses", 2)?;
    let tables = tables::read(&server.config.case)?;
    let pays = pays(&tables.rows);
    // For each sender, its first transfer to each address asked about.
    let mut paid: BTreeMap<&str, BTreeMap<&str, &Row>> = BTreeMap::new();
    for row in tables
        .rows
        .iter()
        .filter(|r| r.from != r.to && moved_something(r) && asked.contains(&r.to))
    {
        paid.entry(&row.from)
            .or_default()
            .entry(&row.to)
            .or_insert(row);
    }
    let mut shared: Vec<_> = paid.into_iter().filter(|(_, to)| to.len() > 1).collect();
    shared.sort_by_key(|(from, to)| (std::cmp::Reverse(to.len()), *from));
    let mut receipts = BTreeSet::new();
    let total = shared.len();
    let items: Vec<_> = shared
        .iter()
        .take(SHOWN)
        .map(|(from, to)| {
            let wallets = pays.get(from).map_or(0, BTreeSet::len);
            let each = to.iter().map(|(who, row)| {
                receipts.insert(row.receipt.clone());
                object([
                    ("address", address(who)),
                    ("first_time", time(&row.time)),
                    ("signature", signature(&row.signature)),
                    ("receipt", digest(&row.receipt)),
                ])
            });
            object([
                ("from", address(from)),
                ("paid", list(each)),
                ("wallets_it_pays", count(wallets)),
                ("likely_service", Json::Bool(wallets >= SERVICE_PAYS)),
            ])
        })
        .collect();
    Ok(Outcome {
        value: object([
            ("tier", text("derived")),
            ("shared_funders", list(items)),
            ("shared_funders_total", count(total)),
            (
                "limits",
                text(
                    "This only covers the transfers the case holds. One wallet paying several others doesn't show who owns them.",
                ),
            ),
        ]),
        receipts: receipts.into_iter().collect(),
        ..Outcome::default()
    })
}
