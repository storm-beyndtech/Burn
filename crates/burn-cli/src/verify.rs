//! `burn verify` (ADR-025, amended): reads every receipt in a case again, straight from the
//! endpoint, and reports each one. The receipt cache is never opened here, so nothing can be
//! answered from it.

use std::io::Write;

use burn_chain_solana::Transport;
use burn_core::case::CaseFolder;
use burn_core::chain::AdapterError;
use burn_core::receipt::{ChainKind, Json};
use burn_core::verify::{
    COMPARISON_RULES, ChainCheck, Endpoint, Outcome, Reader, Report, Stored, to_json, verify,
};

use crate::args::VerifyArgs;
use crate::{FetchError, genesis_hash, resolve_network};

/// Sends a receipt's request again as a JSON-RPC call, over any [`Transport`].
pub struct RpcReader<T> {
    transport: T,
}

impl<T: Transport> RpcReader<T> {
    pub fn new(transport: T) -> Self {
        Self { transport }
    }
}

impl<T: Transport> Reader for RpcReader<T> {
    async fn read(&self, method: &str, params: &str) -> Result<Vec<u8>, String> {
        // `params` is canonical JSON already, so it goes in as it is.
        let body = format!(
            r#"{{"id":1,"jsonrpc":"2.0","method":{},"params":{params}}}"#,
            Json::String(method.into()).to_canonical()
        );
        self.transport.post(body.as_bytes()).await
    }
}

/// `burn verify`, after the arguments are parsed. With `--offline`, `transport` is `None` and
/// nothing is sent. Returns the exit code.
pub async fn verify_command<T: Transport>(
    transport: Option<T>,
    args: &VerifyArgs,
    out: &mut dyn Write,
) -> Result<i32, FetchError> {
    if !args.case.join("receipts").is_dir() {
        return Err(FetchError::Usage(format!(
            "{} isn't a case folder: it has no receipts/",
            args.case.display()
        )));
    }
    let folder = CaseFolder::new(&args.case);
    let (report, against) = match transport.filter(|_| !args.offline) {
        None => (verify::<RpcReader<T>>(&folder, None).await?, None),
        Some(transport) => {
            let genesis = genesis_hash(&transport)
                .await
                .map_err(|e| FetchError::Read(AdapterError::Transport(e)))?;
            let network =
                resolve_network(args.network.as_deref(), &genesis).map_err(FetchError::Usage)?;
            let reader = RpcReader::new(transport);
            let endpoint = Endpoint {
                reader: &reader,
                chain: ChainKind::Solana,
                network: &network,
            };
            (verify(&folder, Some(endpoint)).await?, Some(network))
        }
    };
    if args.json {
        writeln!(out, "{}", to_json(&report).to_canonical())?;
    } else {
        human(&report, args, against.as_deref(), out)?;
    }
    Ok(report.exit_code())
}

fn human(
    report: &Report,
    args: &VerifyArgs,
    network: Option<&str>,
    out: &mut dyn Write,
) -> Result<(), FetchError> {
    match network {
        Some(network) => writeln!(
            out,
            "Verifying {} against Solana {network} ({COMPARISON_RULES}).",
            args.case.display()
        )?,
        None => writeln!(
            out,
            "Verifying {} offline: stored bytes only, the chain not asked.",
            args.case.display()
        )?,
    }
    for o in &report.receipts {
        writeln!(
            out,
            "  {}  {:<24} stored {:<8}  chain {}",
            label(o),
            o.method.as_deref().unwrap_or("?"),
            stored_word(&o.stored),
            chain_word(&o.chain)
        )?;
        match &o.stored {
            Stored::Match => {}
            Stored::Mismatch(why) | Stored::Missing(why) => writeln!(out, "      stored: {why}")?,
        }
        match &o.chain {
            ChainCheck::Unavailable(why) => writeln!(out, "      {why}")?,
            ChainCheck::Mismatch(diff) => {
                for d in &diff.differences {
                    writeln!(
                        out,
                        "      {}: {} -> {}",
                        if d.path.is_empty() {
                            "(response)"
                        } else {
                            &d.path
                        },
                        d.stored.as_deref().unwrap_or("(absent)"),
                        d.now.as_deref().unwrap_or("(absent)")
                    )?;
                }
                if diff.more > 0 {
                    writeln!(out, "      and {} more differences (see --json)", diff.more)?;
                }
            }
            ChainCheck::Match | ChainCheck::NotRequested => {}
        }
    }
    if !report.off_chain.is_empty() {
        writeln!(out, "Cited off-chain, not chain-verifiable:")?;
        for o in &report.off_chain {
            writeln!(out, "  {}  {}  {}", o.id, o.title, o.source)?;
        }
    }
    for note in &report.notes {
        writeln!(out, "Note: {note}")?;
    }
    let count = |f: &dyn Fn(&Outcome) -> bool| report.receipts.iter().filter(|o| f(o)).count();
    writeln!(
        out,
        "{} receipts. Stored: {} match, {} mismatch, {} missing. Chain: {}.",
        report.receipts.len(),
        count(&|o| o.stored == Stored::Match),
        count(&|o| matches!(o.stored, Stored::Mismatch(_))),
        count(&|o| matches!(o.stored, Stored::Missing(_))),
        if report.offline {
            "not requested".to_string()
        } else {
            format!(
                "{} match, {} mismatch, {} unavailable",
                count(&|o| o.chain == ChainCheck::Match),
                count(&|o| matches!(o.chain, ChainCheck::Mismatch(_))),
                count(&|o| matches!(o.chain, ChainCheck::Unavailable(_))),
            )
        }
    )?;
    Ok(())
}

/// The digest's first 12 digits and what was read, shortened.
fn label(o: &Outcome) -> String {
    let subject = o.subject.as_deref().unwrap_or("");
    let subject = if subject.chars().count() > 12 {
        format!("{}…", subject.chars().take(12).collect::<String>())
    } else {
        subject.to_string()
    };
    format!("{}  {:<13}", &o.digest[..12.min(o.digest.len())], subject)
}

fn stored_word(s: &Stored) -> &'static str {
    match s {
        Stored::Match => "match",
        Stored::Mismatch(_) => "mismatch",
        Stored::Missing(_) => "missing",
    }
}

fn chain_word(c: &ChainCheck) -> &'static str {
    match c {
        ChainCheck::Match => "match",
        ChainCheck::Mismatch(_) => "mismatch",
        ChainCheck::Unavailable(_) => "unavailable",
        ChainCheck::NotRequested => "not requested",
    }
}
