//! The HTTP transport: JSON-RPC over HTTPS to the user's endpoint. Errors never carry the URL,
//! which may hold a provider key.

use std::time::Duration;

use burn_chain_solana::Transport;
use reqwest::StatusCode;
use reqwest::header::{CONTENT_TYPE, HeaderMap, RETRY_AFTER};

/// How long an endpoint may say nothing before a request counts as unanswered.
pub const TIMEOUT: Duration = Duration::from_secs(60);

/// How long one answer may take in all. A whole block is megabytes, and a slow line that's still
/// receiving isn't a failure.
pub const LONGEST_ANSWER: Duration = Duration::from_secs(600);

/// How many more times a rate-limited request (HTTP 429) is sent before it counts as
/// unanswered. Public endpoints limit reads per second, and a case holds many receipts.
pub const RETRIES: u32 = 5;

/// The longest Burn waits before one retry, whatever `Retry-After` asks for.
pub const LONGEST_WAIT: Duration = Duration::from_secs(30);

pub struct HttpTransport {
    client: reqwest::Client,
    url: reqwest::Url,
    first_wait: Duration,
}

impl HttpTransport {
    pub fn new(url: &str) -> Result<Self, String> {
        let url =
            reqwest::Url::parse(url).map_err(|_| "the RPC endpoint isn't a URL".to_string())?;
        if url.scheme() != "https" && url.scheme() != "http" {
            return Err("the RPC endpoint must be an http or https URL".into());
        }
        let client = reqwest::Client::builder()
            .read_timeout(TIMEOUT)
            .timeout(LONGEST_ANSWER)
            .user_agent(concat!("burn/", env!("CARGO_PKG_VERSION")))
            .build()
            .map_err(|e| format!("couldn't set up HTTPS: {}", e.without_url()))?;
        Ok(Self {
            client,
            url,
            first_wait: Duration::from_secs(1),
        })
    }

    /// Sets the wait before the first retry; each later one doubles it. For tests.
    #[must_use]
    pub fn with_first_wait(mut self, wait: Duration) -> Self {
        self.first_wait = wait;
        self
    }
}

/// The wait before retry `attempt` (0 for the first): `Retry-After` in seconds when the
/// endpoint sends it, otherwise doubling from `first`, and never longer than [`LONGEST_WAIT`].
fn wait_before(attempt: u32, first: Duration, headers: &HeaderMap) -> Duration {
    let asked = headers
        .get(RETRY_AFTER)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.trim().parse::<u64>().ok())
        .map(Duration::from_secs);
    asked
        .unwrap_or_else(|| first.saturating_mul(1 << attempt.min(16)))
        .min(LONGEST_WAIT)
}

/// Why a request got no answer at all, in words for whoever is reading, and never with the URL.
fn why_unsent(error: reqwest::Error) -> String {
    if error.is_timeout() {
        "the endpoint took too long to answer".into()
    } else if error.is_connect() {
        "couldn't reach the endpoint; check the connection and the URL".into()
    } else {
        error.without_url().to_string()
    }
}

impl Transport for HttpTransport {
    async fn post(&self, body: &[u8]) -> Result<Vec<u8>, String> {
        let mut attempt = 0;
        let response = loop {
            let response = self
                .client
                .post(self.url.clone())
                .header(CONTENT_TYPE, "application/json")
                .body(body.to_vec())
                .send()
                .await
                .map_err(why_unsent)?;
            if response.status() != StatusCode::TOO_MANY_REQUESTS || attempt == RETRIES {
                break response;
            }
            tokio::time::sleep(wait_before(attempt, self.first_wait, response.headers())).await;
            attempt += 1;
        };
        let status = response.status();
        if status == StatusCode::TOO_MANY_REQUESTS {
            return Err(format!(
                "the endpoint answered HTTP {status} {} times; it limits how fast it can be read",
                RETRIES + 1
            ));
        }
        if !status.is_success() {
            return Err(format!("the endpoint answered HTTP {status}"));
        }
        let bytes = response
            .bytes()
            .await
            .map_err(|e| e.without_url().to_string())?;
        Ok(bytes.to_vec())
    }
}
