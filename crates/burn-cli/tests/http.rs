//! The HTTP transport against a local server: a rate-limited read is retried, and gives up
//! after [`RETRIES`] more tries.

use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpListener;
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::thread;
use std::time::Duration;

use burn_chain_solana::Transport;
use burn_cli::http::{HttpTransport, RETRIES};

/// Serves `answers` in order, one per connection, then stops. Returns the URL and a count of
/// the requests it saw.
fn serve(answers: Vec<&'static str>) -> (String, Arc<AtomicUsize>) {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}/", listener.local_addr().unwrap());
    let seen = Arc::new(AtomicUsize::new(0));
    let count = Arc::clone(&seen);
    thread::spawn(move || {
        for answer in answers {
            let (stream, _) = listener.accept().unwrap();
            let mut reader = BufReader::new(stream.try_clone().unwrap());
            let mut length = 0;
            loop {
                let mut line = String::new();
                reader.read_line(&mut line).unwrap();
                if let Some(value) = line.to_ascii_lowercase().strip_prefix("content-length:") {
                    length = value.trim().parse().unwrap();
                }
                if line == "\r\n" {
                    break;
                }
            }
            let mut body = vec![0; length];
            reader.read_exact(&mut body).unwrap();
            count.fetch_add(1, Ordering::SeqCst);
            (&stream).write_all(answer.as_bytes()).unwrap();
        }
    });
    (url, seen)
}

const LIMITED: &str =
    "HTTP/1.1 429 Too Many Requests\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";
const LIMITED_NOW: &str = "HTTP/1.1 429 Too Many Requests\r\nRetry-After: 0\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";
const OK: &str = "HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\n{}";

fn post(url: &str) -> Result<Vec<u8>, String> {
    let transport = HttpTransport::new(url)
        .unwrap()
        .with_first_wait(Duration::from_millis(5));
    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .unwrap()
        .block_on(transport.post(br#"{"id":1}"#))
}

#[test]
fn a_rate_limited_read_is_retried_until_it_is_answered() {
    let (url, seen) = serve(vec![LIMITED, LIMITED_NOW, OK]);
    assert_eq!(post(&url).unwrap(), b"{}");
    assert_eq!(seen.load(Ordering::SeqCst), 3);
}

#[test]
fn a_read_still_limited_after_every_retry_is_unanswered() {
    let answers = vec![LIMITED_NOW; RETRIES as usize + 1];
    let (url, seen) = serve(answers);
    let error = post(&url).unwrap_err();
    assert!(error.contains("429"), "{error}");
    assert!(
        !error.contains("127.0.0.1"),
        "the error must not name the endpoint: {error}"
    );
    assert_eq!(seen.load(Ordering::SeqCst), RETRIES as usize + 1);
}
