//! Receipts (ADR-025): one chain read, its raw response kept exactly as fetched, and the
//! SHA-256 of a canonical form that two reads of the same data share. README.md documents
//! the canonical form.

mod canonical;

use std::collections::BTreeMap;
use std::fmt;

use sha2::{Digest as _, Sha256};

pub use canonical::{CanonicalError, ErrorKind, Json, MAX_DEPTH, canonical_number, parse};

/// The canonical rules a digest was computed under. Changing a rule makes a new version;
/// it never changes what an old digest means (ADR-025, amendment 5).
pub const CANONICAL_RULES: &str = "burn-canonical/1";

/// The family of chain a receipt was read from.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum ChainKind {
    Solana,
    Evm,
}

impl ChainKind {
    pub fn as_str(self) -> &'static str {
        match self {
            ChainKind::Solana => "solana",
            ChainKind::Evm => "evm",
        }
    }
}

/// Where on the chain the read was anchored: a slot or block number, and the block hash when
/// the chain reports one.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Anchor {
    pub number: u64,
    pub hash: Option<String>,
}

/// One chain read.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Receipt {
    pub chain: ChainKind,
    /// The Solana cluster (`mainnet-beta`) or the EVM chain id (`eip155:8453`).
    pub network: String,
    /// The RPC method, such as `getTransaction`.
    pub method: String,
    /// The request parameters, as JSON text.
    pub params: String,
    /// The commitment or finality the read asked for: `finalized`, `confirmed`, `safe`, `latest`.
    pub finality: String,
    pub anchor: Option<Anchor>,
    /// When the read was made, RFC 3339 in UTC.
    pub fetched_at: String,
    /// The response body exactly as received. Never rewritten.
    pub raw: Vec<u8>,
}

/// A SHA-256 digest, written as 64 lowercase hex digits.
#[derive(Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub struct Sha256Digest(pub [u8; 32]);

impl Sha256Digest {
    pub fn of(bytes: &[u8]) -> Self {
        Self(Sha256::digest(bytes).into())
    }

    pub fn to_hex(&self) -> String {
        self.0.iter().map(|b| format!("{b:02x}")).collect()
    }

    /// Reads 64 lowercase hex digits.
    pub fn from_hex(text: &str) -> Option<Self> {
        if text.len() != 64 || !text.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f')) {
            return None;
        }
        let mut bytes = [0u8; 32];
        for (k, byte) in bytes.iter_mut().enumerate() {
            *byte = u8::from_str_radix(&text[2 * k..2 * k + 2], 16).ok()?;
        }
        Some(Self(bytes))
    }
}

impl fmt::Display for Sha256Digest {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.to_hex())
    }
}

impl fmt::Debug for Sha256Digest {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "sha256:{}", self.to_hex())
    }
}

impl Receipt {
    /// The request alone, as canonical JSON: chain, network, method, params and finality.
    pub fn request(&self) -> Result<Json, CanonicalError> {
        Ok(object([
            ("chain", Json::String(self.chain.as_str().into())),
            ("finality", Json::String(self.finality.clone())),
            ("method", Json::String(self.method.clone())),
            ("network", Json::String(self.network.clone())),
            ("params", parse(self.params.as_bytes())?),
        ]))
    }

    /// The digest of the request alone: what identifies the read, whatever it returned.
    pub fn request_key(&self) -> Result<Sha256Digest, CanonicalError> {
        Ok(Sha256Digest::of(self.request()?.to_canonical().as_bytes()))
    }

    /// The response with the JSON-RPC transport fields (`jsonrpc` and `id`) taken off the
    /// envelope. Everything else, `error` included, is kept.
    pub fn normalised_response(&self) -> Result<Json, CanonicalError> {
        let mut response = parse(&self.raw)?;
        if let Json::Object(fields) = &mut response
            && fields.contains_key("jsonrpc")
        {
            fields.remove("jsonrpc");
            fields.remove("id");
        }
        Ok(response)
    }

    /// The canonical form the digest covers: the rules version, the request and the normalised
    /// response. When it was fetched, the anchor and the raw formatting are left out, so two
    /// reads of the same data have the same digest.
    pub fn canonical_form(&self) -> Result<String, CanonicalError> {
        Ok(object([
            ("request", self.request()?),
            ("response", self.normalised_response()?),
            ("rules", Json::String(CANONICAL_RULES.into())),
        ])
        .to_canonical())
    }

    /// SHA-256 of [`Receipt::canonical_form`].
    pub fn digest(&self) -> Result<Sha256Digest, CanonicalError> {
        Ok(Sha256Digest::of(self.canonical_form()?.as_bytes()))
    }

    /// SHA-256 of the raw bytes, which answers "are these the bytes that were stored?"
    /// (ADR-025, amendment 3).
    pub fn raw_digest(&self) -> Sha256Digest {
        Sha256Digest::of(&self.raw)
    }
}

fn object<const N: usize>(fields: [(&str, Json); N]) -> Json {
    Json::Object(
        fields
            .into_iter()
            .map(|(k, v)| (k.to_owned(), v))
            .collect::<BTreeMap<_, _>>(),
    )
}
