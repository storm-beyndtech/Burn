//! The case's observed transfers, from the tables the core writes (`transfers/*.csv`, ADR-042).

use std::fs;
use std::io::ErrorKind;
use std::path::Path;

use burn_core::case::{CaseError, TRANSFER_COLUMNS};
use burn_core::receipt::Json;

use crate::clock;
use crate::value::{
    address, digest, digest_hex, network, object, signature, text, time, units, untrusted,
};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Row {
    pub signature: String,
    /// Empty when the chain gave none.
    pub time: String,
    pub from: String,
    pub to: String,
    pub lamports: String,
    pub token: String,
    pub units: String,
    pub fee_payer: String,
    pub receipt: String,
    pub instruction: String,
    pub network: String,
}

impl Row {
    /// The time in a form whose text order is time order; `None` when the row has no usable time.
    pub fn when(&self) -> Option<String> {
        clock::is_utc(&self.time).then(|| clock::sortable(&self.time))
    }

    pub fn to_json(&self) -> Json {
        let (asset, amount, unit) = if self.token.is_empty() {
            (text("SOL"), &self.lamports, "lamports")
        } else {
            (address(&self.token), &self.units, "base units")
        };
        object([
            ("signature", signature(&self.signature)),
            ("time", time(&self.time)),
            ("from", address(&self.from)),
            ("to", address(&self.to)),
            ("asset", asset),
            ("amount", units(amount)),
            ("unit", text(unit)),
            ("instruction", position(&self.instruction)),
            ("network", network(&self.network)),
            ("receipt", digest(&self.receipt)),
        ])
    }
}

/// An instruction's place in its transaction: `2`, or `0.6` for an inner one.
fn position(s: &str) -> Json {
    if !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit() || b == b'.') {
        text(s)
    } else {
        untrusted(s)
    }
}

#[derive(Debug, Default)]
pub struct Tables {
    /// In time order; rows without a time come last.
    pub rows: Vec<Row>,
    pub files: usize,
    /// Tables and rows that aren't in the format the core writes. They're counted, never guessed.
    pub skipped: usize,
}

pub fn read(case: &Path) -> Result<Tables, CaseError> {
    let mut tables = Tables::default();
    let entries = match fs::read_dir(case.join("transfers")) {
        Ok(entries) => entries,
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(tables),
        Err(e) => return Err(e.into()),
    };
    for entry in entries {
        let entry = entry?;
        let path = entry.path();
        // A link could point anywhere outside the case.
        if !entry.file_type()?.is_file() || path.extension().is_none_or(|e| e != "csv") {
            continue;
        }
        tables.files += 1;
        let table = String::from_utf8_lossy(&fs::read(&path)?).into_owned();
        let mut lines = table.lines();
        if lines.next() != Some(TRANSFER_COLUMNS.join(",").as_str()) {
            tables.skipped += 1;
            continue;
        }
        for line in lines.filter(|line| !line.is_empty()) {
            match row(line) {
                Some(row) => tables.rows.push(row),
                None => tables.skipped += 1,
            }
        }
    }
    tables.rows.sort_by_cached_key(|row| {
        let when = row.when();
        (when.is_none(), when, row.signature.clone())
    });
    Ok(tables)
}

fn row(line: &str) -> Option<Row> {
    // The core quotes a field only when it holds a comma, a quote or a line break, and no column
    // of a real transfer does.
    if line.contains('"') {
        return None;
    }
    let fields: [&str; 12] = line.split(',').collect::<Vec<_>>().try_into().ok()?;
    let [
        signature,
        time,
        from,
        to,
        lamports,
        token,
        units,
        _kind,
        fee_payer,
        receipt,
        instruction,
        network,
    ] = fields.map(String::from);
    // A transfer with no receipt isn't observed (ADR-025).
    digest_hex(&receipt)?;
    Some(Row {
        signature,
        time,
        from,
        to,
        lamports,
        token,
        units,
        fee_payer,
        receipt,
        instruction,
        network,
    })
}
