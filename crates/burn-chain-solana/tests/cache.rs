//! BW-05-07: the adapter reads through the receipt cache, so a cached answer keeps the receipt
//! first read, `fetched_at` included, and a bypass always reads the chain again.

use std::cell::Cell;
use std::fs;
use std::path::PathBuf;
use std::pin::pin;
use std::sync::atomic::{AtomicU32, Ordering};
use std::task::{Context, Poll, Waker};

use burn_chain_solana::{Recorded, SolanaAdapter, Transport};
use burn_core::cache::{CachePolicy, ReceiptCache};
use burn_core::chain::{AdapterError, ChainAdapter, TxId};

const SOL_TRANSFER: &str =
    "5Hfwije2fm1TtUPM3YJ2nokwYEXJFeSz1AjNAB2QSsxt9McjpcAUuCNQ8fPbGJHjxWiDnh7Kn6H3GUjsa9rbH9cv";

fn now<F: Future>(future: F) -> F::Output {
    match pin!(future).poll(&mut Context::from_waker(Waker::noop())) {
        Poll::Ready(output) => output,
        Poll::Pending => panic!("a recorded transport never waits"),
    }
}

/// Recorded responses, counting how many requests reach them.
struct Counting {
    inner: Recorded,
    calls: Cell<u32>,
}

impl Transport for Counting {
    async fn post(&self, body: &[u8]) -> Result<Vec<u8>, String> {
        self.calls.set(self.calls.get() + 1);
        self.inner.post(body).await
    }
}

/// A clock that moves on a second at every read.
fn ticking() -> String {
    static SECOND: AtomicU32 = AtomicU32::new(0);
    format!(
        "2026-12-18T22:00:{:02}Z",
        SECOND.fetch_add(1, Ordering::SeqCst) % 60
    )
}

fn setup(name: &str, policy: CachePolicy) -> (SolanaAdapter<&'static Counting>, PathBuf) {
    let dir =
        std::env::temp_dir().join(format!("burn-adapter-cache-{}-{name}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    let recordings = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/recordings");
    let transport: &'static Counting = Box::leak(Box::new(Counting {
        inner: Recorded::from_dir(recordings).unwrap(),
        calls: Cell::new(0),
    }));
    let adapter = SolanaAdapter::new(transport, "mainnet-beta")
        .with_clock(ticking)
        .with_cache(ReceiptCache::open(&dir).unwrap(), policy);
    (adapter, dir)
}

/// Reads a transaction and returns when its receipt says it was fetched.
fn fetched_at(adapter: &SolanaAdapter<&'static Counting>, id: &str) -> String {
    let read = now(adapter.transaction(&TxId(id.into()), "finalized")).unwrap();
    assert!(read.value().is_some());
    read.receipts()[0].fetched_at.clone()
}

#[test]
fn a_cached_answer_keeps_its_first_receipt() {
    let (adapter, dir) = setup("use", CachePolicy::Use);
    let first = fetched_at(&adapter, SOL_TRANSFER);
    let second = fetched_at(&adapter, SOL_TRANSFER);
    assert_eq!(
        second, first,
        "the cached receipt keeps the time it was first read"
    );
    let read = now(adapter.transaction(&TxId(SOL_TRANSFER.into()), "finalized")).unwrap();
    assert_eq!(
        read.receipts()[0].anchor.as_ref().unwrap().number,
        483_134_776
    );
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn only_one_request_reaches_the_chain() {
    let (adapter, dir) = setup("count", CachePolicy::Use);
    for _ in 0..3 {
        fetched_at(&adapter, SOL_TRANSFER);
    }
    let transport = counting(&adapter);
    assert_eq!(transport.calls.get(), 1);
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn a_bypass_always_reads_the_chain_again() {
    let (adapter, dir) = setup("bypass", CachePolicy::Bypass);
    let first = fetched_at(&adapter, SOL_TRANSFER);
    let second = fetched_at(&adapter, SOL_TRANSFER);
    assert_ne!(second, first);
    assert_eq!(counting(&adapter).calls.get(), 2);
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn an_error_is_never_cached() {
    let (adapter, dir) = setup("error", CachePolicy::Use);
    for _ in 0..2 {
        let result = now(adapter.block(483_126_811, "finalized"));
        assert!(matches!(result, Err(AdapterError::Unavailable(_))));
    }
    assert_eq!(counting(&adapter).calls.get(), 2);
    fs::remove_dir_all(dir).unwrap();
}

/// The adapter's transport, for counting.
fn counting(adapter: &SolanaAdapter<&'static Counting>) -> &'static Counting {
    adapter.transport()
}
