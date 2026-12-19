//! BW-05-04: the receipt cache answers a second identical fetch without a call, detects a
//! corrupted entry by its hash and fetches again, and can be bypassed.

use std::cell::Cell;
use std::fs;
use std::path::PathBuf;
use std::pin::pin;
use std::task::{Context, Poll, Waker};

use burn_core::cache::{CacheError, CachePolicy, Fetched, Lookup, ReceiptCache, Request};
use burn_core::receipt::{Anchor, ChainKind, Receipt};

/// Runs a future that is ready at once: the mock transport never waits.
fn now<F: Future>(future: F) -> F::Output {
    match pin!(future).poll(&mut Context::from_waker(Waker::noop())) {
        Poll::Ready(output) => output,
        Poll::Pending => panic!("the mock transport never waits"),
    }
}

/// A fresh, empty folder for one test.
fn folder(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("burn-cache-test-{}-{name}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    dir
}

fn request() -> Request {
    Request {
        chain: ChainKind::Solana,
        network: "mainnet-beta".into(),
        method: "getTransaction".into(),
        params: r#"["5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQUW", {"encoding": "json", "maxSupportedTransactionVersion": 0}]"#.into(),
        finality: "finalized".into(),
    }
}

/// A mock transport: answers `request()` and counts its calls.
struct Transport {
    calls: Cell<u32>,
}

impl Transport {
    fn new() -> Self {
        Self {
            calls: Cell::new(0),
        }
    }

    async fn get(&self, request: &Request) -> Result<Receipt, String> {
        self.calls.set(self.calls.get() + 1);
        Ok(Receipt {
            chain: request.chain,
            network: request.network.clone(),
            method: request.method.clone(),
            params: request.params.clone(),
            finality: request.finality.clone(),
            anchor: Some(Anchor {
                number: 312_004_118,
                hash: None,
            }),
            fetched_at: format!("2026-12-18T10:00:0{}Z", self.calls.get()),
            raw: br#"{"jsonrpc":"2.0","id":1,"result":{"slot":312004118,"meta":{"err":null}}}"#
                .to_vec(),
        })
    }
}

fn fetch(cache: &ReceiptCache, transport: &Transport, policy: CachePolicy) -> Fetched {
    let request = request();
    now(cache.fetch(&request, policy, || transport.get(&request))).expect("fetch")
}

fn only_file(dir: PathBuf) -> PathBuf {
    let mut files: Vec<_> = fs::read_dir(dir)
        .unwrap()
        .map(|e| e.unwrap().path())
        .collect();
    assert_eq!(files.len(), 1, "one file expected");
    files.pop().unwrap()
}

#[test]
fn a_second_identical_fetch_makes_no_call() {
    let dir = folder("second");
    let cache = ReceiptCache::open(&dir).unwrap();
    let transport = Transport::new();

    let first = fetch(&cache, &transport, CachePolicy::Use);
    let second = fetch(&cache, &transport, CachePolicy::Use);

    assert_eq!(transport.calls.get(), 1);
    assert!(!first.from_cache);
    assert!(second.from_cache);
    assert_eq!(second.receipt.raw, first.receipt.raw);
    assert_eq!(second.receipt.anchor, first.receipt.anchor);
    assert_eq!(second.receipt.fetched_at, first.receipt.fetched_at);
    assert_eq!(
        second.receipt.digest().unwrap(),
        first.receipt.digest().unwrap()
    );
    assert_eq!(
        second.receipt.request_key().unwrap(),
        request().key().unwrap()
    );
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn the_cache_survives_reopening() {
    let dir = folder("reopen");
    let transport = Transport::new();
    fetch(
        &ReceiptCache::open(&dir).unwrap(),
        &transport,
        CachePolicy::Use,
    );
    let again = fetch(
        &ReceiptCache::open(&dir).unwrap(),
        &transport,
        CachePolicy::Use,
    );
    assert_eq!(transport.calls.get(), 1);
    assert!(again.from_cache);
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn a_corrupted_blob_is_detected_and_fetched_again() {
    let dir = folder("blob");
    let cache = ReceiptCache::open(&dir).unwrap();
    let transport = Transport::new();
    fetch(&cache, &transport, CachePolicy::Use);

    let blob = only_file(dir.join("blobs"));
    let mut bytes = fs::read(&blob).unwrap();
    bytes[40] ^= 0x01;
    fs::write(&blob, bytes).unwrap();

    assert!(matches!(
        cache.lookup(&request()).unwrap(),
        Lookup::Corrupt(_)
    ));
    let refetched = fetch(&cache, &transport, CachePolicy::Use);
    assert_eq!(transport.calls.get(), 2);
    assert!(!refetched.from_cache);

    // The fresh read repaired the entry.
    assert!(matches!(cache.lookup(&request()).unwrap(), Lookup::Hit(_)));
    assert!(fetch(&cache, &transport, CachePolicy::Use).from_cache);
    assert_eq!(transport.calls.get(), 2);
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn a_missing_blob_or_broken_metadata_is_fetched_again() {
    let dir = folder("meta");
    let cache = ReceiptCache::open(&dir).unwrap();
    let transport = Transport::new();
    fetch(&cache, &transport, CachePolicy::Use);

    fs::remove_file(only_file(dir.join("blobs"))).unwrap();
    assert!(matches!(
        cache.lookup(&request()).unwrap(),
        Lookup::Corrupt(_)
    ));
    assert!(!fetch(&cache, &transport, CachePolicy::Use).from_cache);

    fs::write(only_file(dir.join("requests")), b"{\"format\":").unwrap();
    assert!(matches!(
        cache.lookup(&request()).unwrap(),
        Lookup::Corrupt(_)
    ));
    assert!(!fetch(&cache, &transport, CachePolicy::Use).from_cache);
    assert_eq!(transport.calls.get(), 3);
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn an_entry_moved_to_another_key_is_not_trusted() {
    let dir = folder("moved");
    let cache = ReceiptCache::open(&dir).unwrap();
    let transport = Transport::new();
    fetch(&cache, &transport, CachePolicy::Use);

    let other = Request {
        finality: "confirmed".into(),
        ..request()
    };
    let entry = only_file(dir.join("requests"));
    let moved = dir
        .join("requests")
        .join(format!("{}.json", other.key().unwrap().to_hex()));
    fs::copy(entry, moved).unwrap();

    assert!(matches!(cache.lookup(&other).unwrap(), Lookup::Corrupt(_)));
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn a_caller_can_bypass_the_cache() {
    let dir = folder("bypass");
    let cache = ReceiptCache::open(&dir).unwrap();
    let transport = Transport::new();

    fetch(&cache, &transport, CachePolicy::Use);
    let bypassed = fetch(&cache, &transport, CachePolicy::Bypass);
    assert_eq!(transport.calls.get(), 2);
    assert!(!bypassed.from_cache);

    // The bypassed read is still stored, so a later cached read gets the newest receipt.
    let cached = fetch(&cache, &transport, CachePolicy::Use);
    assert!(cached.from_cache);
    assert_eq!(cached.receipt.fetched_at, bypassed.receipt.fetched_at);
    assert_eq!(transport.calls.get(), 2);
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn a_receipt_for_another_request_is_refused() {
    let dir = folder("wrong");
    let cache = ReceiptCache::open(&dir).unwrap();
    let transport = Transport::new();
    let asked = request();
    let answered = Request {
        method: "getSignaturesForAddress".into(),
        ..request()
    };

    let result = now(cache.fetch(&asked, CachePolicy::Use, || transport.get(&answered)));
    assert!(matches!(result, Err(CacheError::WrongReceipt)));
    assert_eq!(cache.lookup(&asked).unwrap(), Lookup::Miss);
    assert_eq!(cache.lookup(&answered).unwrap(), Lookup::Miss);
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn a_failed_fetch_stores_nothing() {
    let dir = folder("failed");
    let cache = ReceiptCache::open(&dir).unwrap();
    let result = now(cache.fetch(&request(), CachePolicy::Use, || async {
        Err::<Receipt, _>("node unavailable".to_string())
    }));
    assert!(matches!(result, Err(CacheError::Fetch(_))));
    assert_eq!(cache.lookup(&request()).unwrap(), Lookup::Miss);
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn the_request_key_matches_the_receipts() {
    let transport = Transport::new();
    let receipt = now(transport.get(&request())).unwrap();
    assert_eq!(Request::of(&receipt), request());
    assert_eq!(request().key().unwrap(), receipt.request_key().unwrap());
}
