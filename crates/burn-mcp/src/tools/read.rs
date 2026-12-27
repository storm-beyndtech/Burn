//! Reading the case folder.

use std::fs;
use std::path::Path;

use burn_chain_solana::Transport;
use burn_core::receipt::{Json, Receipt, parse};

use super::args::Args;
use super::{Outcome, ToolError, transfers as tables};
use crate::budget::Metered;
use crate::server::Server;
use crate::value::{
    count, is_address, is_signature, list, method, network, object, text, time, untrusted,
};

/// The most characters of a response or a note in one answer.
const PART: usize = 20_000;
/// The longest note read, in bytes.
const MAX_NOTE: u64 = 4 << 20;

fn found(value: Json) -> Result<Outcome, ToolError> {
    Ok(Outcome {
        value,
        ..Outcome::default()
    })
}

pub fn overview<T: Transport>(server: &Server<T>) -> Result<Outcome, ToolError> {
    let tables = tables::read(&server.config.case)?;
    let dated: Vec<_> = tables.rows.iter().filter(|r| r.when().is_some()).collect();
    let can_fetch =
        server.transport.is_some() && server.config.capabilities.allows(super::Group::Fetch);
    let left = server.transport.as_ref().map_or(0, Metered::left);
    let edge = |row: Option<&&tables::Row>| row.map_or(Json::Null, |r| time(&r.time));
    found(object([
        ("run", text(&server.config.run)),
        ("receipts", count(server.folder.receipt_digests()?.len())),
        ("transfers", count(tables.rows.len())),
        ("transfer_tables", count(tables.files)),
        ("skipped", count(tables.skipped)),
        ("first_transfer", edge(dated.first())),
        ("last_transfer", edge(dated.last())),
        ("notes", count(note_paths(&server.config.case)?.len())),
        (
            "proposals",
            count(super::propose::saved(&server.config.case)?),
        ),
        ("can_fetch", Json::Bool(can_fetch)),
        (
            "requests_left",
            if can_fetch {
                Json::Number(left.to_string())
            } else {
                Json::Null
            },
        ),
    ]))
}

pub fn transfers<T: Transport>(server: &Server<T>, args: &mut Args) -> Result<Outcome, ToolError> {
    let who = args.maybe_address("address")?;
    let from = args.maybe_time("from_time")?;
    let to = args.maybe_time("to_time")?;
    let limit = args.number("limit", 50, 1..=200)?;
    let offset = args.offset()?;
    let tables = tables::read(&server.config.case)?;
    let matching: Vec<_> = tables
        .rows
        .iter()
        .filter(|row| {
            let when = row.when();
            who.as_ref().is_none_or(|w| row.from == *w || row.to == *w)
                && from
                    .as_ref()
                    .is_none_or(|f| when.as_ref().is_some_and(|w| w >= f))
                && to
                    .as_ref()
                    .is_none_or(|t| when.as_ref().is_some_and(|w| w <= t))
        })
        .collect();
    let page: Vec<_> = matching.iter().skip(offset).take(limit).collect();
    let mut receipts: Vec<_> = page.iter().map(|row| row.receipt.clone()).collect();
    receipts.sort();
    receipts.dedup();
    Ok(Outcome {
        value: object([
            ("transfers", list(page.iter().map(|row| row.to_json()))),
            ("total", count(matching.len())),
            ("next_offset", next(offset, page.len(), matching.len())),
            ("skipped", count(tables.skipped)),
        ]),
        receipts,
        ..Outcome::default()
    })
}

/// Where the next page starts, or null after the last.
fn next(offset: usize, shown: usize, total: usize) -> Json {
    if shown > 0 && offset + shown < total {
        count(offset + shown)
    } else {
        Json::Null
    }
}

/// What a receipt is about: the address or signature its request names.
fn subject(receipt: &Receipt) -> Json {
    match parse(receipt.params.as_bytes()) {
        Ok(Json::Array(params)) => match params.first() {
            Some(Json::String(s)) if is_address(s) || is_signature(s) => text(s),
            Some(Json::String(s)) => untrusted(s),
            _ => Json::Null,
        },
        _ => Json::Null,
    }
}

pub fn receipts<T: Transport>(server: &Server<T>, args: &mut Args) -> Result<Outcome, ToolError> {
    let limit = args.number("limit", 50, 1..=100)?;
    let offset = args.offset()?;
    let digests = server.folder.receipt_digests()?;
    let page: Vec<_> = digests.iter().skip(offset).take(limit).collect();
    let mut touched = Vec::new();
    let mut items = Vec::new();
    for hex in &page {
        let named = format!("sha256:{hex}");
        let digest = crate::value::digest(&named);
        items.push(match server.folder.read_receipt(hex) {
            Ok(receipt) => {
                touched.push(named);
                object([
                    ("digest", digest),
                    ("matches_its_files", Json::Bool(true)),
                    ("method", method(&receipt.method)),
                    ("subject", subject(&receipt)),
                    ("network", network(&receipt.network)),
                    ("fetched_at", time(&receipt.fetched_at)),
                ])
            }
            Err(_) => object([("digest", digest), ("matches_its_files", Json::Bool(false))]),
        });
    }
    Ok(Outcome {
        value: object([
            ("receipts", list(items)),
            ("total", count(digests.len())),
            ("next_offset", next(offset, page.len(), digests.len())),
        ]),
        receipts: touched,
        ..Outcome::default()
    })
}

pub fn receipt<T: Transport>(server: &Server<T>, args: &mut Args) -> Result<Outcome, ToolError> {
    let hex = args.digest("digest")?;
    let offset = args.offset()?;
    if !server.folder.receipt_digests()?.contains(&hex) {
        return Err(ToolError::Failed(
            "The case holds no receipt with that digest.".into(),
        ));
    }
    let receipt = server.folder.read_receipt(&hex)?;
    let response = String::from_utf8_lossy(&receipt.raw);
    let (part, next_offset) = part(&response, offset);
    let named = format!("sha256:{hex}");
    Ok(Outcome {
        value: object([
            ("digest", text(&named)),
            ("method", method(&receipt.method)),
            ("subject", subject(&receipt)),
            ("network", network(&receipt.network)),
            ("fetched_at", time(&receipt.fetched_at)),
            ("response", untrusted(&part)),
            ("next_offset", next_offset),
        ]),
        receipts: vec![named],
        ..Outcome::default()
    })
}

/// [`PART`] characters of `whole` from `offset`, and where the next part starts.
fn part(whole: &str, offset: usize) -> (String, Json) {
    let mut rest = whole.chars().skip(offset);
    let part: String = rest.by_ref().take(PART).collect();
    let next = if rest.next().is_some() {
        count(offset + PART)
    } else {
        Json::Null
    };
    (part, next)
}

/// Every Markdown note in the case, with forward slashes, sorted. Hidden folders and links are
/// left out: a link could lead outside the case.
fn note_paths(case: &Path) -> Result<Vec<String>, ToolError> {
    fn walk(dir: &Path, prefix: &str, depth: usize, out: &mut Vec<String>) -> std::io::Result<()> {
        for entry in fs::read_dir(dir)? {
            let entry = entry?;
            let kind = entry.file_type()?;
            let name = entry.file_name();
            let Some(name) = name.to_str().filter(|n| !n.starts_with('.')) else {
                continue;
            };
            let path = format!("{prefix}{name}");
            if kind.is_dir() && depth > 0 && name != "node_modules" {
                walk(&entry.path(), &format!("{path}/"), depth - 1, out)?;
            } else if kind.is_file() && name.ends_with(".md") {
                out.push(path);
            }
        }
        Ok(())
    }
    let mut paths = Vec::new();
    walk(case, "", 16, &mut paths)
        .map_err(|_| ToolError::Failed("The case folder can't be listed.".into()))?;
    paths.sort();
    Ok(paths)
}

pub fn notes<T: Transport>(server: &Server<T>, args: &mut Args) -> Result<Outcome, ToolError> {
    let limit = args.number("limit", 200, 1..=500)?;
    let offset = args.offset()?;
    let paths = note_paths(&server.config.case)?;
    let page: Vec<_> = paths.iter().skip(offset).take(limit).collect();
    found(object([
        ("notes", list(page.iter().map(|path| untrusted(path)))),
        ("total", count(paths.len())),
        ("next_offset", next(offset, page.len(), paths.len())),
    ]))
}

pub fn note<T: Transport>(server: &Server<T>, args: &mut Args) -> Result<Outcome, ToolError> {
    let path = args.text("path")?;
    let offset = args.offset()?;
    // Only a path the listing gives is ever opened, so no path can lead out of the case.
    if !note_paths(&server.config.case)?.contains(&path) {
        return Err(ToolError::Failed(
            "The case has no note at that path.".into(),
        ));
    }
    let file = server.config.case.join(&path);
    let unreadable = |_| ToolError::Failed("The note can't be read.".into());
    if fs::metadata(&file).map_err(unreadable)?.len() > MAX_NOTE {
        return Err(ToolError::Failed("The note is larger than 4 MiB.".into()));
    }
    let bytes = fs::read(&file).map_err(unreadable)?;
    let (part, next_offset) = part(&String::from_utf8_lossy(&bytes), offset);
    found(object([
        ("path", untrusted(&path)),
        ("note", untrusted(&part)),
        ("next_offset", next_offset),
    ]))
}
