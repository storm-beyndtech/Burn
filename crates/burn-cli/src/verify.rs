//! `burn verify` (ADR-025, amended): reads every receipt in a case again, straight from the
//! endpoint, and reports each one. The receipt cache is never opened here, so nothing can be
//! answered from it.

use std::collections::{BTreeMap, BTreeSet, VecDeque};
use std::io::Write;

use burn_chain_solana::{SolanaAdapter, Transport};
use burn_core::case::{BlockRecord, CaseFolder, WindowFolder, WindowRecord};
use burn_core::chain::{AdapterError, ChainAdapter};
use burn_core::receipt::{ChainKind, Json};
use burn_core::verify::{
    COMPARISON_RULES, ChainCheck, Diff, Difference, Endpoint, Outcome, Reader, Report, Stored,
    WindowCheck, compare_block, to_json, verify,
};

use crate::args::{DEFAULT_PARALLEL, VerifyArgs};
use crate::window::{Running, first_done, slots_text};
use crate::{FetchError, genesis_hash, resolve_network};

/// Sends a receipt's request again as a JSON-RPC call, over any [`Transport`].
pub struct RpcReader<'a, T> {
    transport: &'a T,
}

impl<'a, T: Transport> RpcReader<'a, T> {
    pub fn new(transport: &'a T) -> Self {
        Self { transport }
    }
}

impl<T: Transport> Reader for RpcReader<'_, T> {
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
    if !args.case.join("receipts").is_dir() && !args.case.join("windows").is_dir() {
        return Err(FetchError::Usage(format!(
            "{} isn't a case folder: it has no receipts/ or windows/",
            args.case.display()
        )));
    }
    let folder = CaseFolder::new(&args.case);
    let (report, against) = match transport.filter(|_| !args.offline) {
        None => {
            let mut report = verify::<RpcReader<T>>(&folder, None).await?;
            report.windows = windows::<T>(&folder, None).await?;
            (report, None)
        }
        Some(transport) => {
            let genesis = genesis_hash(&transport)
                .await
                .map_err(|e| FetchError::Read(AdapterError::Transport(e)))?;
            let network =
                resolve_network(args.network.as_deref(), &genesis).map_err(FetchError::Usage)?;
            // No cache is given to it: a verification reads the chain.
            let adapter = SolanaAdapter::new(transport, network.clone());
            let reader = RpcReader::new(adapter.transport());
            let endpoint = Endpoint {
                reader: &reader,
                chain: ChainKind::Solana,
                network: &network,
            };
            let mut report = verify(&folder, Some(endpoint)).await?;
            report.windows = windows(&folder, Some(&adapter)).await?;
            (report, Some(network))
        }
    };
    if args.json {
        writeln!(out, "{}", to_json(&report).to_canonical())?;
    } else {
        human(&report, args, against.as_deref(), out)?;
    }
    Ok(report.exit_code())
}

/// Verifies every window in the case: its tables against their records, its summary against its
/// blocks, and, with an endpoint, each block against the chain.
async fn windows<T: Transport>(
    case: &CaseFolder,
    adapter: Option<&SolanaAdapter<T>>,
) -> Result<Vec<WindowCheck>, FetchError> {
    let mut checks = Vec::new();
    for (folder, window) in case.windows()? {
        let mut records = BTreeMap::new();
        let mut blocks: BTreeMap<u64, Outcome> = BTreeMap::new();
        for slot in folder.block_numbers()? {
            let mut outcome = Outcome {
                digest: String::new(),
                method: Some("getBlock".into()),
                subject: Some(slot.to_string()),
                stored: Stored::Match,
                chain: ChainCheck::NotRequested,
            };
            match folder.read_record(slot) {
                Ok(Some(record)) => {
                    outcome.digest = record.read.to_hex();
                    if let Err(e) = folder.check_table(&record) {
                        outcome.stored = Stored::Mismatch(e.to_string());
                    }
                    records.insert(slot, record);
                }
                Ok(None) => outcome.stored = Stored::Missing("the block's record is gone".into()),
                Err(e) => {
                    outcome.stored = Stored::Mismatch(e.to_string());
                    if adapter.is_some() {
                        outcome.chain =
                            ChainCheck::Unavailable("the block's record can't be read".into());
                    }
                }
            }
            blocks.insert(slot, outcome);
        }
        let mut summary = Outcome {
            digest: String::new(),
            method: Some("window.json".into()),
            subject: Some(format!("{} slots", window.slots())),
            stored: summary_stored(case, &window, &records),
            chain: ChainCheck::NotRequested,
        };
        if let Some(adapter) = adapter {
            if (adapter.chain(), adapter.network()) == (folder.chain, folder.network.as_str()) {
                summary.chain = closing_again(adapter, &folder, &window).await;
                blocks_again(adapter, &folder, &records, &mut blocks).await?;
            } else {
                let elsewhere = ChainCheck::Unavailable(format!(
                    "read from {}; the endpoint serves {}",
                    folder.network,
                    adapter.network()
                ));
                summary.chain = elsewhere.clone();
                for outcome in blocks.values_mut() {
                    outcome.chain = elsewhere.clone();
                }
            }
        }
        checks.push(WindowCheck {
            path: folder.path().to_string(),
            summary,
            blocks: blocks.into_values().collect(),
            gaps: window.settled.gaps,
        });
    }
    Ok(checks)
}

/// Whether `window.json` says what its blocks and the receipts it cites say.
fn summary_stored(
    case: &CaseFolder,
    window: &WindowRecord,
    records: &BTreeMap<u64, BlockRecord>,
) -> Stored {
    let closing = window.closing.as_ref().map(|(_, receipt)| receipt);
    let cited = window.from.receipts.iter().chain(&window.to.receipts);
    for digest in cited.chain(closing) {
        if let Err(e) = case.read_receipt(&digest.to_hex()) {
            return Stored::Mismatch(format!("a receipt it cites: {e}"));
        }
    }
    if window.follows_from(records) {
        Stored::Match
    } else {
        Stored::Mismatch(
            "it doesn't follow from the blocks beside it; fetching the window again writes it anew"
                .into(),
        )
    }
}

/// Reads the block that closes the window again: it's what settles the window's last slots.
async fn closing_again<T: Transport>(
    adapter: &SolanaAdapter<T>,
    folder: &WindowFolder,
    window: &WindowRecord,
) -> ChainCheck {
    let Some((link, _)) = &window.closing else {
        return ChainCheck::NotRequested;
    };
    let block = match adapter.block(link.number, &folder.finality).await {
        Ok(read) => read.into_parts().0,
        Err(e) => return ChainCheck::Unavailable(format!("block {}: {e}", link.number)),
    };
    let mut diff = Diff::default();
    for (path, stored, now) in [
        ("closedBy.hash", link.hash.clone(), block.hash),
        (
            "closedBy.parent.slot",
            link.parent_number.to_string(),
            block.parent_slot.to_string(),
        ),
        (
            "closedBy.parent.hash",
            link.parent_hash.clone(),
            block.parent_hash,
        ),
    ] {
        if stored != now {
            diff.differences.push(Difference {
                path: path.into(),
                stored: Some(stored),
                now: Some(now),
            });
        }
    }
    if diff.differences.is_empty() {
        ChainCheck::Match
    } else {
        ChainCheck::Mismatch(diff)
    }
}

/// Reads each block again, several at once, and compares it with its record. A read that fails is
/// tried once more: over hundreds of blocks, one lost answer is ordinary.
async fn blocks_again<T: Transport>(
    adapter: &SolanaAdapter<T>,
    folder: &WindowFolder,
    records: &BTreeMap<u64, BlockRecord>,
    outcomes: &mut BTreeMap<u64, Outcome>,
) -> Result<(), FetchError> {
    let mut next: VecDeque<u64> = records.keys().copied().collect();
    let mut failed: BTreeSet<u64> = BTreeSet::new();
    let mut running: Running<_> = Vec::new();
    loop {
        while running.len() < DEFAULT_PARALLEL as usize
            && let Some(slot) = next.pop_front()
        {
            let read = adapter.block_transfers(slot, &folder.finality);
            running.push((slot, Box::pin(read)));
        }
        let Some((slot, answer)) = first_done(&mut running).await else {
            return Ok(());
        };
        let chain = match answer {
            Ok(read) => {
                let (block, receipts) = read.into_parts();
                let (now, _) = folder.record(&block, &receipts[0])?;
                compare_block(&records[&slot], &now)
            }
            Err(_) if failed.insert(slot) => {
                next.push_back(slot);
                continue;
            }
            Err(e) => ChainCheck::Unavailable(e.to_string()),
        };
        if let Some(outcome) = outcomes.get_mut(&slot) {
            outcome.chain = chain;
        }
    }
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
        outcome(o, out)?;
    }
    for w in &report.windows {
        // A window has a block for every slot or so: only those with something to say are listed.
        writeln!(out, "  {}", w.path)?;
        let quiet = |o: &Outcome| {
            o.stored == Stored::Match
                && matches!(o.chain, ChainCheck::Match | ChainCheck::NotRequested)
        };
        for o in std::iter::once(&w.summary).chain(&w.blocks) {
            if !quiet(o) {
                outcome(o, out)?;
            }
        }
        for gap in &w.gaps {
            writeln!(
                out,
                "      not covered: {}: {}",
                slots_text(gap.from, gap.to),
                gap.why
            )?;
        }
        writeln!(out, "      {}", tally(&w.blocks, "blocks", report.offline))?;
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
    writeln!(
        out,
        "{}",
        tally(&report.receipts, "receipts", report.offline)
    )?;
    Ok(())
}

/// One outcome, with what's wrong under it.
fn outcome(o: &Outcome, out: &mut dyn Write) -> Result<(), FetchError> {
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
    Ok(())
}

/// How many of these outcomes gave each answer.
fn tally(outcomes: &[Outcome], what: &str, offline: bool) -> String {
    let count = |f: &dyn Fn(&Outcome) -> bool| outcomes.iter().filter(|o| f(o)).count();
    format!(
        "{} {what}. Stored: {} match, {} mismatch, {} missing. Chain: {}.",
        outcomes.len(),
        count(&|o| o.stored == Stored::Match),
        count(&|o| matches!(o.stored, Stored::Mismatch(_))),
        count(&|o| matches!(o.stored, Stored::Missing(_))),
        if offline {
            "not requested".to_string()
        } else {
            format!(
                "{} match, {} mismatch, {} unavailable",
                count(&|o| o.chain == ChainCheck::Match),
                count(&|o| matches!(o.chain, ChainCheck::Mismatch(_))),
                count(&|o| matches!(o.chain, ChainCheck::Unavailable(_))),
            )
        }
    )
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
