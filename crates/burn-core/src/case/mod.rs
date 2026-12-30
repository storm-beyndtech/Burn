//! The case-folder writer (ADR-042): receipts into `receipts/`, and each transaction's transfers
//! as a transfer table in `transfers/` that the knowledge graph reads (ADR-031).
//!
//! What's written is never rewritten. A receipt with the same digest, or a table for a
//! transaction that already has one, keeps the file that was there first ("earlier receipts are
//! kept", ADR-025 amendment 1).

mod window;

use std::collections::BTreeMap;
use std::fmt;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use crate::chain::{Asset, Transaction};
use crate::receipt::{
    Anchor, CANONICAL_RULES, CanonicalError, ChainKind, Json, Receipt, Sha256Digest, parse,
};

pub use window::{
    BlockRecord, Bound, Gap, Link, NOT_SHOWN, Run, Settled, WINDOW_COLUMNS, WindowFolder,
    WindowRecord, settle, unix_seconds,
};

/// The receipt file's format version.
pub const RECEIPT_VERSION: u64 = 1;

/// The transfer table's columns, in order. Every table has all of them (ADR-042).
pub const TRANSFER_COLUMNS: [&str; 12] = [
    "signature",
    "block_time",
    "from_address",
    "to_address",
    "lamports",
    "token_address",
    "units",
    "kind",
    "fee_payer",
    "receipt",
    "instruction",
    "network",
];

/// What a write did.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Written {
    /// A new file, at this path relative to the case folder.
    New(String),
    /// The file was already there and was kept as it is.
    Kept(String),
    /// Nothing to write: a failed transaction, or one that moved nothing.
    Nothing,
}

/// Why a write or a read failed.
#[derive(Debug)]
pub enum CaseError {
    Io(io::Error),
    /// The receipt's params or response aren't JSON, so it has no digest.
    Canonical(CanonicalError),
    /// A file isn't what the case format says it should be.
    Invalid {
        path: String,
        why: String,
    },
    /// A stored digest doesn't match what the files hold now.
    Mismatch {
        path: String,
        what: &'static str,
    },
}

impl fmt::Display for CaseError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            CaseError::Io(e) => write!(f, "{e}"),
            CaseError::Canonical(e) => write!(f, "not canonical JSON: {e}"),
            CaseError::Invalid { path, why } => write!(f, "{path}: {why}"),
            CaseError::Mismatch { path, what } => write!(f, "{path}: {what} doesn't match"),
        }
    }
}

impl std::error::Error for CaseError {}

impl From<io::Error> for CaseError {
    fn from(e: io::Error) -> Self {
        CaseError::Io(e)
    }
}

impl From<CanonicalError> for CaseError {
    fn from(e: CanonicalError) -> Self {
        CaseError::Canonical(e)
    }
}

/// A case folder on disk.
#[derive(Debug, Clone)]
pub struct CaseFolder {
    root: PathBuf,
}

impl CaseFolder {
    /// The case folder at `root`. Folders are made when something is written into them.
    pub fn new(root: impl Into<PathBuf>) -> Self {
        Self { root: root.into() }
    }

    pub fn root(&self) -> &Path {
        &self.root
    }

    /// Writes `receipts/<digest>.json` and `receipts/<digest>.response.json`.
    pub fn write_receipt(&self, receipt: &Receipt) -> Result<Written, CaseError> {
        let digest = receipt.digest()?.to_hex();
        let file = format!("receipts/{digest}.json");
        if self.root.join(&file).exists() {
            return Ok(Written::Kept(file));
        }
        fs::create_dir_all(self.root.join("receipts"))?;
        // The bytes first: a receipt file never points at a response that isn't there.
        write_new(
            &self.root.join(format!("receipts/{digest}.response.json")),
            &receipt.raw,
        )?;
        write_new(
            &self.root.join(&file),
            pretty(&receipt_json(receipt)?).as_bytes(),
        )?;
        Ok(Written::New(file))
    }

    /// Writes `transfers/<signature>.csv`: one row per transfer, in the transaction's order,
    /// citing `receipt`. A failed transaction moved nothing and gets no table (ADR-031).
    pub fn write_transfers<T, X, C>(
        &self,
        tx: &Transaction<T, X, C>,
        receipt: &Receipt,
    ) -> Result<Written, CaseError> {
        if !tx.succeeded || tx.transfers.is_empty() {
            return Ok(Written::Nothing);
        }
        if !is_file_name(&tx.id.0) {
            return Err(CaseError::Invalid {
                path: "transfers/".into(),
                why: format!("{:?} can't name a file", tx.id.0),
            });
        }
        let file = format!("transfers/{}.csv", tx.id.0);
        if self.root.join(&file).exists() {
            return Ok(Written::Kept(file));
        }
        let digest = format!("sha256:{}", receipt.digest()?.to_hex());
        let mut table = TRANSFER_COLUMNS.join(",");
        table.push('\n');
        for row in transfer_rows(tx, &receipt.network) {
            // `receipt` sits between `fee_payer` and `instruction`.
            let (before, after) = row.split_at(9);
            let row = before
                .iter()
                .chain([&digest])
                .chain(after)
                .map(|field| csv_field(field));
            table.push_str(&row.collect::<Vec<_>>().join(","));
            table.push('\n');
        }
        fs::create_dir_all(self.root.join("transfers"))?;
        write_new(&self.root.join(&file), table.as_bytes())?;
        Ok(Written::New(file))
    }

    /// The digests of the receipts in the folder, sorted.
    pub fn receipt_digests(&self) -> Result<Vec<String>, CaseError> {
        let dir = self.root.join("receipts");
        let entries = match fs::read_dir(&dir) {
            Ok(entries) => entries,
            Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
            Err(e) => return Err(e.into()),
        };
        let mut digests = Vec::new();
        for entry in entries {
            let name = entry?.file_name();
            let Some(name) = name.to_str() else { continue };
            if let Some(digest) = name.strip_suffix(".json")
                && !digest.ends_with(".response")
            {
                digests.push(digest.to_string());
            }
        }
        digests.sort();
        Ok(digests)
    }

    /// Reads a receipt back and checks it: the file names its digest, the request hashes to
    /// `requestKey`, the response bytes hash to `rawDigest`, and the whole to `digest`.
    pub fn read_receipt(&self, digest: &str) -> Result<Receipt, CaseError> {
        let path = format!("receipts/{digest}.json");
        let invalid = |why: &str| CaseError::Invalid {
            path: path.clone(),
            why: why.into(),
        };
        let fields = match parse(&fs::read(self.root.join(&path))?)? {
            Json::Object(fields) => fields,
            _ => return Err(invalid("isn't a JSON object")),
        };
        let text = |name: &str| match fields.get(name) {
            Some(Json::String(s)) => Ok(s.clone()),
            _ => Err(invalid(&format!("`{name}` isn't a string"))),
        };
        if fields.get("version") != Some(&Json::Number(RECEIPT_VERSION.to_string())) {
            return Err(invalid("isn't receipt version 1"));
        }
        if text("rules")? != CANONICAL_RULES {
            return Err(invalid("uses canonical rules this build doesn't know"));
        }
        let chain = match text("chain")?.as_str() {
            "solana" => ChainKind::Solana,
            "evm" => ChainKind::Evm,
            _ => return Err(invalid("names an unknown chain")),
        };
        let params = match fields.get("params") {
            Some(params @ Json::Array(_)) => params.to_canonical(),
            _ => return Err(invalid("`params` isn't an array")),
        };
        let anchor = match fields.get("anchor") {
            Some(Json::Null) => None,
            Some(Json::Object(a)) => Some(Anchor {
                number: match a.get("number") {
                    Some(Json::String(n)) if is_decimal(n) => n
                        .parse()
                        .map_err(|_| invalid("`anchor.number` is too large"))?,
                    _ => return Err(invalid("`anchor.number` isn't a decimal string")),
                },
                hash: match a.get("hash") {
                    Some(Json::Null) => None,
                    Some(Json::String(h)) => Some(h.clone()),
                    _ => return Err(invalid("`anchor.hash` isn't a string or null")),
                },
            }),
            _ => return Err(invalid("`anchor` isn't an object or null")),
        };
        let raw = fs::read(self.root.join(format!("receipts/{digest}.response.json")))?;
        let receipt = Receipt {
            chain,
            network: text("network")?,
            method: text("method")?,
            params,
            finality: text("finality")?,
            anchor,
            fetched_at: text("fetchedAt")?,
            raw,
        };
        let stored = |name: &str| {
            text(name)?
                .strip_prefix("sha256:")
                .and_then(Sha256Digest::from_hex)
                .ok_or_else(|| invalid(&format!("`{name}` isn't a sha256: digest")))
        };
        let mismatch = |what| CaseError::Mismatch {
            path: path.clone(),
            what,
        };
        if stored("rawDigest")? != receipt.raw_digest() {
            return Err(mismatch("rawDigest (the response bytes)"));
        }
        if stored("requestKey")? != receipt.request_key()? {
            return Err(mismatch("requestKey"));
        }
        let actual = receipt.digest()?;
        if stored("digest")? != actual {
            return Err(mismatch("digest"));
        }
        if actual.to_hex() != digest {
            return Err(mismatch("the file name"));
        }
        Ok(receipt)
    }
}

/// One row per transfer, in the transaction's order: [`TRANSFER_COLUMNS`] without `receipt`.
fn transfer_rows<T, X, C>(
    tx: &Transaction<T, X, C>,
    network: &str,
) -> impl Iterator<Item = [String; 11]> {
    let time = tx.time.and_then(rfc3339).unwrap_or_default();
    let fee_payer = tx.signers.first().map(|a| a.0.clone()).unwrap_or_default();
    tx.transfers.iter().map(move |t| {
        // `<outer>` or `<outer>.<inner>` (ADR-032): two identical legs stay two transfers.
        let instruction = t
            .position
            .0
            .iter()
            .map(u32::to_string)
            .collect::<Vec<_>>()
            .join(".");
        let units = t.amount.base_units().to_string();
        let (lamports, token, units) = match &t.asset {
            Asset::Native => (units, String::new(), String::new()),
            Asset::Token(mint) => (String::new(), mint.0.clone(), units),
        };
        [
            tx.id.0.clone(),
            time.clone(),
            t.from.0.clone(),
            t.to.0.clone(),
            lamports,
            token,
            units,
            "transfer".into(),
            fee_payer.clone(),
            instruction,
            network.to_string(),
        ]
    })
}

/// The receipt file's fields (ADR-042).
fn receipt_json(receipt: &Receipt) -> Result<Json, CaseError> {
    let s = |text: &str| Json::String(text.into());
    let sha = |d: Sha256Digest| Json::String(format!("sha256:{}", d.to_hex()));
    let anchor = match &receipt.anchor {
        None => Json::Null,
        Some(a) => Json::Object(BTreeMap::from([
            ("number".into(), s(&a.number.to_string())),
            ("hash".into(), a.hash.as_deref().map_or(Json::Null, s)),
        ])),
    };
    let params = parse(receipt.params.as_bytes())?;
    if !matches!(params, Json::Array(_)) {
        return Err(CaseError::Invalid {
            path: "receipts/".into(),
            why: "a receipt's params must be a JSON array".into(),
        });
    }
    Ok(Json::Object(BTreeMap::from([
        ("version".into(), Json::Number(RECEIPT_VERSION.to_string())),
        ("chain".into(), s(receipt.chain.as_str())),
        ("network".into(), s(&receipt.network)),
        ("method".into(), s(&receipt.method)),
        ("params".into(), params),
        ("finality".into(), s(&receipt.finality)),
        ("anchor".into(), anchor),
        ("fetchedAt".into(), s(&receipt.fetched_at)),
        ("rules".into(), s(CANONICAL_RULES)),
        ("requestKey".into(), sha(receipt.request_key()?)),
        ("digest".into(), sha(receipt.digest()?)),
        ("rawDigest".into(), sha(receipt.raw_digest())),
    ])))
}

/// JSON with two-space indents and sorted keys, so a receipt reads well in a diff. Scalars are
/// written as the canonical form writes them.
fn pretty(value: &Json) -> String {
    fn write(value: &Json, indent: usize, out: &mut String) {
        let pad = |n: usize| "  ".repeat(n);
        match value {
            Json::Array(items) if !items.is_empty() => {
                out.push_str("[\n");
                for (i, item) in items.iter().enumerate() {
                    out.push_str(&pad(indent + 1));
                    write(item, indent + 1, out);
                    out.push_str(if i + 1 < items.len() { ",\n" } else { "\n" });
                }
                out.push_str(&pad(indent));
                out.push(']');
            }
            Json::Object(fields) if !fields.is_empty() => {
                out.push_str("{\n");
                for (i, (key, item)) in fields.iter().enumerate() {
                    out.push_str(&pad(indent + 1));
                    out.push_str(&Json::String(key.clone()).to_canonical());
                    out.push_str(": ");
                    write(item, indent + 1, out);
                    out.push_str(if i + 1 < fields.len() { ",\n" } else { "\n" });
                }
                out.push_str(&pad(indent));
                out.push('}');
            }
            scalar => out.push_str(&scalar.to_canonical()),
        }
    }
    let mut out = String::new();
    write(value, 0, &mut out);
    out.push('\n');
    out
}

/// Creates `path` with `bytes`; never replaces a file that's there.
fn write_new(path: &Path, bytes: &[u8]) -> io::Result<()> {
    use std::io::Write;
    match fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(path)
    {
        Ok(mut file) => file.write_all(bytes),
        Err(e) if e.kind() == io::ErrorKind::AlreadyExists => Ok(()),
        Err(e) => Err(e),
    }
}

fn is_decimal(text: &str) -> bool {
    !text.is_empty()
        && text.bytes().all(|b| b.is_ascii_digit())
        && (text == "0" || !text.starts_with('0'))
}

fn is_file_name(text: &str) -> bool {
    !text.is_empty() && text.bytes().all(|b| b.is_ascii_alphanumeric())
}

/// A CSV field, quoted only when it has to be.
fn csv_field(field: &str) -> String {
    if field.contains([',', '"', '\n', '\r']) {
        format!("\"{}\"", field.replace('"', "\"\""))
    } else {
        field.to_string()
    }
}

/// Unix seconds as RFC 3339 in UTC; `None` before 1970.
fn rfc3339(unix_seconds: i64) -> Option<String> {
    let seconds = u64::try_from(unix_seconds).ok()?;
    let (days, rest) = (seconds / 86_400, seconds % 86_400);
    // Days to a civil date, by eras of 400 years.
    let z = days + 719_468;
    let (era, doe) = (z / 146_097, z % 146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = yoe + era * 400 + u64::from(month <= 2);
    Some(format!(
        "{year:04}-{month:02}-{day:02}T{:02}:{:02}:{:02}Z",
        rest / 3600,
        rest % 3600 / 60,
        rest % 60
    ))
}
