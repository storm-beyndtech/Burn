//! The HTTP transport: JSON-RPC over HTTPS to the user's endpoint. Errors never carry the URL,
//! which may hold a provider key.

use std::time::Duration;

use burn_chain_solana::Transport;
use reqwest::header::CONTENT_TYPE;

/// How long one request may take before it counts as unanswered.
pub const TIMEOUT: Duration = Duration::from_secs(60);

pub struct HttpTransport {
    client: reqwest::Client,
    url: reqwest::Url,
}

impl HttpTransport {
    pub fn new(url: &str) -> Result<Self, String> {
        let url = reqwest::Url::parse(url).map_err(|_| "`--rpc` isn't a URL".to_string())?;
        if url.scheme() != "https" && url.scheme() != "http" {
            return Err("`--rpc` must be an http or https URL".into());
        }
        let client = reqwest::Client::builder()
            .timeout(TIMEOUT)
            .user_agent(concat!("burn/", env!("CARGO_PKG_VERSION")))
            .build()
            .map_err(|e| format!("couldn't set up HTTPS: {}", e.without_url()))?;
        Ok(Self { client, url })
    }
}

impl Transport for HttpTransport {
    async fn post(&self, body: &[u8]) -> Result<Vec<u8>, String> {
        let response = self
            .client
            .post(self.url.clone())
            .header(CONTENT_TYPE, "application/json")
            .body(body.to_vec())
            .send()
            .await
            .map_err(|e| e.without_url().to_string())?;
        let status = response.status();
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
