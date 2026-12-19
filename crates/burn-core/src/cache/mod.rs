//! The receipt cache (ADR-025): a local, content-addressed store so re-runs don't pay for
//! the same read twice. Verification never answers from it (ADR-025, amendment 1); it asks
//! with [`CachePolicy::Bypass`].
//!
//! Layout under the cache folder:
//! - `blobs/<sha256 of the raw bytes>` holds a response exactly as fetched;
//! - `requests/<request key>.json` holds the receipt's other fields, in canonical JSON, and
//!   names its blob.
//!
//! An entry whose blob no longer matches its hash, whose metadata doesn't parse, or whose
//! request no longer hashes to its key is corrupt. It's never returned; the read is made again.

use std::collections::BTreeMap;
use std::fmt;
use std::fs;
use std::future::Future;
use std::io;
use std::path::{Path, PathBuf};

use crate::receipt::{Anchor, CanonicalError, ChainKind, Json, Receipt, Sha256Digest, parse};

const FORMAT: &str = "burn-receipt-cache/1";

/// What a read asks for: everything that identifies it, nothing about the answer.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Request {
    pub chain: ChainKind,
    pub network: String,
    pub method: String,
    /// The request parameters, as JSON text.
    pub params: String,
    pub finality: String,
}

impl Request {
    /// The request a receipt answers.
    pub fn of(receipt: &Receipt) -> Self {
        Self {
            chain: receipt.chain,
            network: receipt.network.clone(),
            method: receipt.method.clone(),
            params: receipt.params.clone(),
            finality: receipt.finality.clone(),
        }
    }

    /// The same key as [`Receipt::request_key`] for any receipt answering this request.
    pub fn key(&self) -> Result<Sha256Digest, CanonicalError> {
        let probe = Receipt {
            chain: self.chain,
            network: self.network.clone(),
            method: self.method.clone(),
            params: self.params.clone(),
            finality: self.finality.clone(),
            anchor: None,
            fetched_at: String::new(),
            raw: Vec::new(),
        };
        probe.request_key()
    }
}

/// Whether a fetch may be answered from the cache.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CachePolicy {
    /// Answer from the cache when it holds a sound entry; otherwise read and store.
    Use,
    /// Always read again, and store the fresh receipt. Verification uses this.
    Bypass,
}

/// A receipt and whether it came from the cache.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Fetched {
    pub receipt: Receipt,
    pub from_cache: bool,
}

/// What the cache holds for a request.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Lookup {
    Hit(Receipt),
    Miss,
    /// An entry is there but can't be trusted.
    Corrupt(String),
}

#[derive(Debug)]
pub enum CacheError<E> {
    Io(io::Error),
    /// The request's params aren't JSON.
    Request(CanonicalError),
    /// The fetched receipt answers a different request.
    WrongReceipt,
    /// The fetch itself failed.
    Fetch(E),
}

impl<E: fmt::Display> fmt::Display for CacheError<E> {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            CacheError::Io(e) => write!(f, "cache i/o: {e}"),
            CacheError::Request(e) => write!(f, "request params: {e}"),
            CacheError::WrongReceipt => {
                write!(f, "the fetched receipt answers a different request")
            }
            CacheError::Fetch(e) => write!(f, "{e}"),
        }
    }
}

impl<E: fmt::Debug + fmt::Display> std::error::Error for CacheError<E> {}

impl<E> From<io::Error> for CacheError<E> {
    fn from(e: io::Error) -> Self {
        CacheError::Io(e)
    }
}

/// A receipt cache in one folder.
#[derive(Debug, Clone)]
pub struct ReceiptCache {
    dir: PathBuf,
}

impl ReceiptCache {
    /// Opens the cache in `dir`, creating it if needed.
    pub fn open(dir: impl Into<PathBuf>) -> io::Result<Self> {
        let dir = dir.into();
        fs::create_dir_all(dir.join("blobs"))?;
        fs::create_dir_all(dir.join("requests"))?;
        Ok(Self { dir })
    }

    /// Answers `request` from the cache when allowed and sound; otherwise calls `fetch`, checks
    /// that its receipt answers `request`, stores it and returns it.
    pub async fn fetch<E, Fut>(
        &self,
        request: &Request,
        policy: CachePolicy,
        fetch: impl FnOnce() -> Fut,
    ) -> Result<Fetched, CacheError<E>>
    where
        Fut: Future<Output = Result<Receipt, E>>,
    {
        let key = request.key().map_err(CacheError::Request)?;
        if policy == CachePolicy::Use
            && let Lookup::Hit(receipt) = self.lookup_key(&key)?
        {
            return Ok(Fetched {
                receipt,
                from_cache: true,
            });
        }
        let receipt = fetch().await.map_err(CacheError::Fetch)?;
        if receipt.request_key().ok() != Some(key) {
            return Err(CacheError::WrongReceipt);
        }
        self.put(&receipt)?;
        Ok(Fetched {
            receipt,
            from_cache: false,
        })
    }

    /// What the cache holds for `request`.
    pub fn lookup(
        &self,
        request: &Request,
    ) -> Result<Lookup, CacheError<std::convert::Infallible>> {
        let key = request.key().map_err(CacheError::Request)?;
        Ok(self.lookup_key(&key)?)
    }

    /// Stores a receipt under its request key, replacing any earlier entry.
    pub fn put(&self, receipt: &Receipt) -> io::Result<()> {
        let key = receipt.request_key().map_err(invalid)?;
        let raw = receipt.raw_digest();
        let blob = self.blob_path(&raw);
        // Blobs are shared by content; rewrite one only when it's missing or no longer sound.
        let sound = fs::read(&blob).is_ok_and(|bytes| Sha256Digest::of(&bytes) == raw);
        if !sound {
            write_atomic(&blob, &receipt.raw)?;
        }
        write_atomic(
            &self.entry_path(&key),
            encode(receipt, &raw).map_err(invalid)?.as_bytes(),
        )
    }

    fn lookup_key(&self, key: &Sha256Digest) -> io::Result<Lookup> {
        let meta = match fs::read(self.entry_path(key)) {
            Ok(bytes) => bytes,
            Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Lookup::Miss),
            Err(e) => return Err(e),
        };
        let Some((receipt_without_raw, raw_digest)) = decode(&meta) else {
            return Ok(Lookup::Corrupt("unreadable metadata".into()));
        };
        let raw = match fs::read(self.blob_path(&raw_digest)) {
            Ok(bytes) => bytes,
            Err(e) if e.kind() == io::ErrorKind::NotFound => {
                return Ok(Lookup::Corrupt("missing blob".into()));
            }
            Err(e) => return Err(e),
        };
        if Sha256Digest::of(&raw) != raw_digest {
            return Ok(Lookup::Corrupt("blob doesn't match its hash".into()));
        }
        let receipt = Receipt {
            raw,
            ..receipt_without_raw
        };
        if receipt.request_key().ok().as_ref() != Some(key) {
            return Ok(Lookup::Corrupt("entry answers a different request".into()));
        }
        Ok(Lookup::Hit(receipt))
    }

    fn blob_path(&self, raw: &Sha256Digest) -> PathBuf {
        self.dir.join("blobs").join(raw.to_hex())
    }

    fn entry_path(&self, key: &Sha256Digest) -> PathBuf {
        self.dir
            .join("requests")
            .join(format!("{}.json", key.to_hex()))
    }
}

fn invalid(e: CanonicalError) -> io::Error {
    io::Error::new(io::ErrorKind::InvalidData, e)
}

/// Writes through a temporary file and a rename, so a reader never sees half an entry.
fn write_atomic(path: &Path, bytes: &[u8]) -> io::Result<()> {
    let tmp = path.with_extension(format!("tmp-{}", std::process::id()));
    fs::write(&tmp, bytes)?;
    fs::rename(&tmp, path).inspect_err(|_| {
        let _ = fs::remove_file(&tmp);
    })
}

fn string(s: &str) -> Json {
    Json::String(s.into())
}

fn encode(receipt: &Receipt, raw: &Sha256Digest) -> Result<String, CanonicalError> {
    let anchor = match &receipt.anchor {
        None => Json::Null,
        Some(a) => Json::Object(BTreeMap::from([
            ("hash".into(), a.hash.as_deref().map_or(Json::Null, string)),
            ("number".into(), Json::Number(a.number.to_string())),
        ])),
    };
    Ok(Json::Object(BTreeMap::from([
        ("anchor".into(), anchor),
        ("chain".into(), string(receipt.chain.as_str())),
        ("fetched_at".into(), string(&receipt.fetched_at)),
        ("finality".into(), string(&receipt.finality)),
        ("format".into(), string(FORMAT)),
        ("method".into(), string(&receipt.method)),
        ("network".into(), string(&receipt.network)),
        ("params".into(), parse(receipt.params.as_bytes())?),
        ("raw".into(), string(&raw.to_hex())),
    ]))
    .to_canonical())
}

/// The receipt (with empty raw bytes) and the digest of its blob, or `None` if unreadable.
fn decode(bytes: &[u8]) -> Option<(Receipt, Sha256Digest)> {
    let Json::Object(fields) = parse(bytes).ok()? else {
        return None;
    };
    let text = |name: &str| match fields.get(name) {
        Some(Json::String(s)) => Some(s.clone()),
        _ => None,
    };
    if text("format")? != FORMAT {
        return None;
    }
    let chain = match text("chain")?.as_str() {
        "solana" => ChainKind::Solana,
        "evm" => ChainKind::Evm,
        _ => return None,
    };
    let anchor = match fields.get("anchor")? {
        Json::Null => None,
        Json::Object(a) => Some(Anchor {
            number: match a.get("number")? {
                Json::Number(n) => n.parse().ok()?,
                _ => return None,
            },
            hash: match a.get("hash")? {
                Json::Null => None,
                Json::String(h) => Some(h.clone()),
                _ => return None,
            },
        }),
        _ => return None,
    };
    let receipt = Receipt {
        chain,
        network: text("network")?,
        method: text("method")?,
        params: fields.get("params")?.to_canonical(),
        finality: text("finality")?,
        anchor,
        fetched_at: text("fetched_at")?,
        raw: Vec::new(),
    };
    Some((receipt, Sha256Digest::from_hex(&text("raw")?)?))
}
