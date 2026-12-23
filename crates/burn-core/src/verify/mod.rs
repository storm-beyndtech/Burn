//! `burn verify` (ADR-025 and its amendment): re-read every receipt in a case and say, for each
//! one, side by side:
//!
//! - **stored**: are these the bytes the receipt names? `match`, `mismatch` or `missing`;
//! - **chain**: does a new read agree? `match`, `mismatch` (with a diff), `unavailable` or
//!   `not requested` (`--offline`).
//!
//! Verification takes a [`Reader`] and nothing else: there is no cache to answer from, so every
//! receipt is read again. Within one run an identical request is sent once. `unavailable` is a
//! gap, never a pass. Off-chain sources a case cites are listed as cited, not chain-verifiable.

use std::collections::{BTreeMap, HashMap};
use std::fs;
use std::future::Future;
use std::io;

use crate::case::{CaseError, CaseFolder};
use crate::receipt::{ChainKind, Json, Receipt, parse};

/// Sends one JSON-RPC request again and returns the response body exactly as it arrived. An
/// error is a request that got no answer: a timeout, a refused connection, an HTTP failure.
pub trait Reader {
    fn read(&self, method: &str, params: &str) -> impl Future<Output = Result<Vec<u8>, String>>;
}

/// The endpoint a live verification reads from.
pub struct Endpoint<'a, R> {
    pub reader: &'a R,
    pub chain: ChainKind,
    pub network: &'a str,
}

/// Are these the stored bytes?
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Stored {
    Match,
    Mismatch(String),
    Missing(String),
}

/// Does a new read agree?
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ChainCheck {
    Match,
    Mismatch(Diff),
    Unavailable(String),
    NotRequested,
}

/// Where a new read differs from the stored one, path by path.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct Diff {
    pub differences: Vec<Difference>,
    /// Differences found beyond the ones listed.
    pub more: usize,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Difference {
    /// A JSON path into the response, such as `result.meta.fee`.
    pub path: String,
    /// The value as stored and as read now, canonical JSON; `None` when absent.
    pub stored: Option<String>,
    pub now: Option<String>,
}

/// The comparison rules this build applies (ADR-025 amendment 5): versioned per RPC method.
///
/// - A **fixed read** (a transaction, a block at a slot, a history page pinned with `before`)
///   must come back the same: any difference is a `mismatch`, with a diff.
/// - A **moving read** answers for the moment it was asked: the chain head, account state,
///   the newest page of an address's history. A standard RPC node can't answer it as it was at
///   the recorded slot, so a later answer that differs is `unavailable`, with the reason; it is
///   neither a pass nor a contradiction. An identical answer is still a `match`.
pub const COMPARISON_RULES: &str = "burn-compare/1";

/// Why a read moves, or `None` for a fixed read.
pub fn moving_read(method: &str, params: &str) -> Option<&'static str> {
    match method {
        "getSlot" | "getBlockHeight" | "getEpochInfo" | "getLatestBlockhash" => {
            Some("the chain head has moved on since this read")
        }
        "getAccountInfo"
        | "getMultipleAccounts"
        | "getBalance"
        | "getTokenAccountBalance"
        | "getTokenAccountsByOwner"
        | "getProgramAccounts"
        | "getTokenSupply" => {
            Some("account state can be read only as it is now, not as it was at the recorded slot")
        }
        "getSignaturesForAddress" => {
            let pinned = matches!(
                parse(params.as_bytes()),
                Ok(Json::Array(items)) if items.iter().any(|item| matches!(
                    item,
                    Json::Object(config) if config.contains_key("before")
                ))
            );
            (!pinned)
                .then_some("the newest page of an address's history grows as transactions arrive")
        }
        _ => None,
    }
}

/// How many differences a diff lists.
pub const MAX_DIFFERENCES: usize = 20;

/// One receipt's two answers.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Outcome {
    pub digest: String,
    pub method: Option<String>,
    /// The first parameter, when it's a string: the signature, address or slot read.
    pub subject: Option<String>,
    pub stored: Stored,
    pub chain: ChainCheck,
}

/// An off-chain source a case cites (`evidence.json` records). Burn can't check it on chain.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OffChain {
    pub id: String,
    pub title: String,
    pub source: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct Report {
    pub receipts: Vec<Outcome>,
    pub off_chain: Vec<OffChain>,
    /// Files verification couldn't read, beside the receipts themselves.
    pub notes: Vec<String>,
    pub offline: bool,
}

/// Exit codes (ADR-025 amendment 4): a mismatch outranks an incomplete check.
impl Report {
    pub fn exit_code(&self) -> i32 {
        let mismatch = self.receipts.iter().any(|o| {
            matches!(o.stored, Stored::Mismatch(_)) || matches!(o.chain, ChainCheck::Mismatch(_))
        });
        let incomplete = self.receipts.iter().any(|o| {
            matches!(o.stored, Stored::Missing(_)) || matches!(o.chain, ChainCheck::Unavailable(_))
        });
        if mismatch {
            2
        } else if incomplete {
            3
        } else {
            0
        }
    }
}

/// What a receipt file claims, read on its own so a receipt with bad bytes can still be
/// re-read and compared.
struct Claim {
    chain: Option<ChainKind>,
    network: String,
    method: String,
    params: String,
    finality: String,
    digest: Option<String>,
}

/// Verifies every receipt in `folder`, reading the chain again through `endpoint`, or with
/// `None` checking only the stored bytes (`--offline`).
pub async fn verify<R: Reader>(
    folder: &CaseFolder,
    endpoint: Option<Endpoint<'_, R>>,
) -> Result<Report, CaseError> {
    let mut report = Report {
        offline: endpoint.is_none(),
        ..Report::default()
    };
    let mut answers: HashMap<(String, String), Result<Vec<u8>, String>> = HashMap::new();
    for digest in folder.receipt_digests()? {
        let stored = match folder.read_receipt(&digest) {
            Ok(_) => Stored::Match,
            Err(CaseError::Io(e)) if e.kind() == io::ErrorKind::NotFound => {
                Stored::Missing("the response bytes are gone".into())
            }
            Err(e) => Stored::Mismatch(e.to_string()),
        };
        let claim = claim(folder, &digest);
        let (method, subject) = match &claim {
            Some(c) => (Some(c.method.clone()), subject(&c.params)),
            None => (None, None),
        };
        let chain = match (&endpoint, &claim) {
            (None, _) => ChainCheck::NotRequested,
            (Some(_), None) => ChainCheck::Unavailable("the receipt file can't be read".into()),
            (Some(endpoint), Some(claim)) => {
                if claim.chain != Some(endpoint.chain) || claim.network != endpoint.network {
                    ChainCheck::Unavailable(format!(
                        "read from {} {}; the endpoint serves {} {}",
                        claim.chain.map_or("an unknown chain", ChainKind::as_str),
                        claim.network,
                        endpoint.chain.as_str(),
                        endpoint.network
                    ))
                } else {
                    let key = (claim.method.clone(), claim.params.clone());
                    if !answers.contains_key(&key) {
                        let answer = endpoint.reader.read(&claim.method, &claim.params).await;
                        answers.insert(key.clone(), answer);
                    }
                    compare(folder, &digest, claim, &answers[&key])
                }
            }
        };
        report.receipts.push(Outcome {
            digest,
            method,
            subject,
            stored,
            chain,
        });
    }
    off_chain(folder, &mut report);
    Ok(report)
}

fn claim(folder: &CaseFolder, digest: &str) -> Option<Claim> {
    let bytes = fs::read(folder.root().join(format!("receipts/{digest}.json"))).ok()?;
    let Json::Object(fields) = parse(&bytes).ok()? else {
        return None;
    };
    let text = |name: &str| match fields.get(name) {
        Some(Json::String(s)) => Some(s.clone()),
        _ => None,
    };
    Some(Claim {
        chain: match text("chain")?.as_str() {
            "solana" => Some(ChainKind::Solana),
            "evm" => Some(ChainKind::Evm),
            _ => None,
        },
        network: text("network")?,
        method: text("method")?,
        params: match fields.get("params")? {
            params @ Json::Array(_) => params.to_canonical(),
            _ => return None,
        },
        finality: text("finality")?,
        digest: text("digest").and_then(|d| d.strip_prefix("sha256:").map(str::to_string)),
    })
}

fn subject(params: &str) -> Option<String> {
    match parse(params.as_bytes()).ok()? {
        Json::Array(items) => match items.first()? {
            Json::String(s) => Some(s.clone()),
            Json::Number(n) => Some(n.clone()),
            _ => None,
        },
        _ => None,
    }
}

/// Compares a new read with what the receipt claims: the same canonical digest is a match.
fn compare(
    folder: &CaseFolder,
    digest: &str,
    claim: &Claim,
    answer: &Result<Vec<u8>, String>,
) -> ChainCheck {
    let raw = match answer {
        Ok(raw) => raw,
        Err(why) => return ChainCheck::Unavailable(why.clone()),
    };
    let new = Receipt {
        chain: claim.chain.unwrap_or(ChainKind::Solana),
        network: claim.network.clone(),
        method: claim.method.clone(),
        params: claim.params.clone(),
        finality: claim.finality.clone(),
        anchor: None,
        fetched_at: String::new(),
        raw: raw.clone(),
    };
    let now = match new.normalised_response() {
        Ok(now) => now,
        Err(e) => return ChainCheck::Unavailable(format!("the endpoint's answer isn't JSON: {e}")),
    };
    let claimed = claim.digest.as_deref().unwrap_or(digest);
    if new.digest().is_ok_and(|d| d.to_hex() == claimed) {
        return ChainCheck::Match;
    }
    // A node that can't serve the data now (pruned history, a lagging node, a rate limit)
    // answers with an error: that's a gap, not a disagreement. A receipt that recorded the
    // same error (a skipped slot) has already matched above.
    if let Json::Object(fields) = &now
        && let Some(error) = fields.get("error")
    {
        return ChainCheck::Unavailable(format!("the endpoint answered {}", error.to_canonical()));
    }
    if let Some(why) = moving_read(&claim.method, &claim.params) {
        return ChainCheck::Unavailable(format!("a moving read: {why}"));
    }
    let stored = fs::read(
        folder
            .root()
            .join(format!("receipts/{digest}.response.json")),
    )
    .ok()
    .and_then(|raw| Receipt { raw, ..new.clone() }.normalised_response().ok());
    let mut out = Diff::default();
    match stored {
        Some(stored) => difference("", Some(&stored), Some(&now), &mut out),
        None => out.differences.push(Difference {
            path: String::new(),
            stored: None,
            now: Some(shorten(now.to_canonical())),
        }),
    }
    if out.differences.is_empty() {
        // Same response, so the claim itself was changed: the stored check says how.
        out.differences.push(Difference {
            path: "digest".into(),
            stored: Some(claimed.into()),
            now: new.digest().ok().map(|d| d.to_hex()),
        });
    }
    ChainCheck::Mismatch(out)
}

fn difference(path: &str, stored: Option<&Json>, now: Option<&Json>, out: &mut Diff) {
    match (stored, now) {
        (Some(Json::Object(a)), Some(Json::Object(b))) => {
            let keys: std::collections::BTreeSet<&String> = a.keys().chain(b.keys()).collect();
            for key in keys {
                let child = if path.is_empty() {
                    key.clone()
                } else {
                    format!("{path}.{key}")
                };
                difference(&child, a.get(key), b.get(key), out);
            }
        }
        (Some(Json::Array(a)), Some(Json::Array(b))) => {
            for i in 0..a.len().max(b.len()) {
                difference(&format!("{path}[{i}]"), a.get(i), b.get(i), out);
            }
        }
        (a, b) if a == b => {}
        (a, b) => {
            if out.differences.len() < MAX_DIFFERENCES {
                out.differences.push(Difference {
                    path: path.to_string(),
                    stored: a.map(|v| shorten(v.to_canonical())),
                    now: b.map(|v| shorten(v.to_canonical())),
                });
            } else {
                out.more += 1;
            }
        }
    }
}

fn shorten(text: String) -> String {
    const MAX: usize = 120;
    if text.chars().count() <= MAX {
        text
    } else {
        format!("{}…", text.chars().take(MAX).collect::<String>())
    }
}

fn off_chain(folder: &CaseFolder, report: &mut Report) {
    let Ok(bytes) = fs::read(folder.root().join("evidence.json")) else {
        return;
    };
    let records = match parse(&bytes) {
        Ok(Json::Object(mut fields)) => match fields.remove("records") {
            Some(Json::Array(records)) => records,
            _ => Vec::new(),
        },
        _ => {
            report
                .notes
                .push("evidence.json isn't JSON, so its sources aren't listed".into());
            return;
        }
    };
    for record in records {
        if let Json::Object(fields) = record {
            let text = |name: &str| match fields.get(name) {
                Some(Json::String(s)) => s.clone(),
                _ => String::new(),
            };
            report.off_chain.push(OffChain {
                id: text("id"),
                title: text("title"),
                source: text("source"),
            });
        }
    }
}

/// The report as JSON, every outcome listed (`--json`).
pub fn to_json(report: &Report) -> Json {
    let s = |t: &str| Json::String(t.into());
    let opt = |t: &Option<String>| t.as_deref().map_or(Json::Null, s);
    let receipts = report
        .receipts
        .iter()
        .map(|o| {
            let (stored, stored_why) = match &o.stored {
                Stored::Match => ("match", None),
                Stored::Mismatch(why) => ("mismatch", Some(why.clone())),
                Stored::Missing(why) => ("missing", Some(why.clone())),
            };
            let mut chain = BTreeMap::new();
            let result = match &o.chain {
                ChainCheck::Match => "match",
                ChainCheck::NotRequested => "not requested",
                ChainCheck::Unavailable(why) => {
                    chain.insert("reason".into(), s(why));
                    "unavailable"
                }
                ChainCheck::Mismatch(diff) => {
                    let differences = diff
                        .differences
                        .iter()
                        .map(|d| {
                            Json::Object(BTreeMap::from([
                                ("path".into(), s(&d.path)),
                                ("stored".into(), opt(&d.stored)),
                                ("now".into(), opt(&d.now)),
                            ]))
                        })
                        .collect();
                    chain.insert("differences".into(), Json::Array(differences));
                    chain.insert("more".into(), Json::Number(diff.more.to_string()));
                    "mismatch"
                }
            };
            chain.insert("result".into(), s(result));
            let mut stored_json = BTreeMap::from([("result".into(), s(stored))]);
            if let Some(why) = stored_why {
                stored_json.insert("reason".into(), s(&why));
            }
            Json::Object(BTreeMap::from([
                ("digest".into(), s(&format!("sha256:{}", o.digest))),
                ("method".into(), opt(&o.method)),
                ("subject".into(), opt(&o.subject)),
                ("stored".into(), Json::Object(stored_json)),
                ("chain".into(), Json::Object(chain)),
            ]))
        })
        .collect();
    let off_chain = report
        .off_chain
        .iter()
        .map(|o| {
            Json::Object(BTreeMap::from([
                ("id".into(), s(&o.id)),
                ("title".into(), s(&o.title)),
                ("source".into(), s(&o.source)),
                ("result".into(), s("cited, not chain-verifiable")),
            ]))
        })
        .collect();
    Json::Object(BTreeMap::from([
        ("offline".into(), Json::Bool(report.offline)),
        ("rules".into(), s(COMPARISON_RULES)),
        (
            "exitCode".into(),
            Json::Number(report.exit_code().to_string()),
        ),
        ("receipts".into(), Json::Array(receipts)),
        ("offChain".into(), Json::Array(off_chain)),
        (
            "notes".into(),
            Json::Array(report.notes.iter().map(|n| s(n)).collect()),
        ),
    ]))
}
