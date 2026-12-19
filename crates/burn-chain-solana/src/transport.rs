//! How a JSON-RPC body reaches an endpoint. The adapter only builds requests and reads
//! responses; a transport carries the bytes. The HTTP transport lives with the `burn` binary
//! (BW-05-07), which is given the user's endpoint. [`Recorded`] answers from recorded
//! responses, with no network at all.

use std::fs;
use std::future::Future;
use std::io;
use std::path::Path;

use burn_core::receipt::{Json, parse};

/// Sends one JSON-RPC request body and returns the response body exactly as it arrived.
pub trait Transport {
    /// An error is a request that never got an answer: no connection, a timeout, a refused
    /// status. Its text must never contain the endpoint's credentials.
    fn post(&self, body: &[u8]) -> impl Future<Output = Result<Vec<u8>, String>>;
}

impl<T: Transport + ?Sized> Transport for &T {
    fn post(&self, body: &[u8]) -> impl Future<Output = Result<Vec<u8>, String>> {
        (**self).post(body)
    }
}

/// Answers from recorded responses: each `<name>.request.json` in a folder, paired with
/// `<name>.response.json`, whose bytes are returned unchanged. Requests match when they are
/// the same once the JSON-RPC `id` and `jsonrpc` fields are set aside, so key order and
/// spacing don't matter.
#[derive(Debug, Clone, Default)]
pub struct Recorded {
    entries: Vec<(String, Vec<u8>)>,
}

impl Recorded {
    /// Loads every recording in `dir`.
    pub fn from_dir(dir: impl AsRef<Path>) -> io::Result<Self> {
        let mut entries = Vec::new();
        for entry in fs::read_dir(dir.as_ref())? {
            let path = entry?.path();
            let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
                continue;
            };
            let Some(stem) = name.strip_suffix(".request.json") else {
                continue;
            };
            let request = fs::read(&path)?;
            let response = fs::read(path.with_file_name(format!("{stem}.response.json")))?;
            let key = request_key(&request).ok_or_else(|| {
                io::Error::new(
                    io::ErrorKind::InvalidData,
                    format!("{name} isn't a JSON-RPC request"),
                )
            })?;
            entries.push((key, response));
        }
        Ok(Self { entries })
    }

    /// Adds one recording.
    pub fn with(mut self, request: &[u8], response: &[u8]) -> Option<Self> {
        self.entries
            .push((request_key(request)?, response.to_vec()));
        Some(self)
    }
}

impl Transport for Recorded {
    async fn post(&self, body: &[u8]) -> Result<Vec<u8>, String> {
        let key = request_key(body).ok_or("the request isn't a JSON-RPC request")?;
        self.entries
            .iter()
            .find(|(k, _)| *k == key)
            .map(|(_, response)| response.clone())
            .ok_or_else(|| format!("no recording for {key}"))
    }
}

/// The request without its transport fields, canonical.
fn request_key(body: &[u8]) -> Option<String> {
    let Json::Object(mut fields) = parse(body).ok()? else {
        return None;
    };
    fields.remove("id");
    fields.remove("jsonrpc");
    Some(Json::Object(fields).to_canonical())
}
