//! `burn fetch --from --to` (ADR-053): every transfer between two moments, block by block.
//!
//! The node's list of blocks says where to start; the blocks themselves say what's missing. Each
//! names the block it was built on, so a block the list left out is asked for by its slot, and a
//! slot nothing shows to be empty stays a gap.

use std::collections::{BTreeMap, BTreeSet};
use std::future::{Future, poll_fn};
use std::io::Write;
use std::pin::Pin;
use std::task::Poll;

use burn_chain_solana::{DECODER, SolanaAdapter, Transport};
use burn_core::case::{BlockRecord, Bound, CaseFolder, Link, WindowFolder, WindowRecord, settle};
use burn_core::chain::{AdapterError, ChainAdapter};
use burn_core::receipt::{ChainKind, Receipt, Sha256Digest};

use crate::args::{Moment, WindowArgs};
use crate::{FetchError, Summary, write_receipts};

/// The longest window, in slots: what one `getBlocks` answers for, a little over two days.
pub const LONGEST: u64 = 500_000;

/// How many reads may fail one after another before the rest aren't tried.
const FAILURES_IN_A_ROW: usize = 8;

/// How many blocks are read between two lines of progress.
const EVERY: usize = 25;

/// A block's place in the chain and the receipt that shows it.
#[derive(Debug, Clone)]
struct Header {
    link: Link,
    receipt: Receipt,
}

impl Header {
    fn time(&self) -> Result<i64, FetchError> {
        self.link.time.ok_or_else(|| {
            FetchError::Usage(format!(
                "block {} states no time, so a time can't be placed near it: use slots",
                self.link.number
            ))
        })
    }

    fn digest(&self) -> Result<Sha256Digest, FetchError> {
        Ok(self.receipt.digest().map_err(AdapterError::Canonical)?)
    }
}

impl From<AdapterError> for FetchError {
    fn from(e: AdapterError) -> Self {
        FetchError::Read(e)
    }
}

/// The block at `slot`.
async fn header<T: Transport>(
    adapter: &SolanaAdapter<T>,
    slot: u64,
    finality: &str,
) -> Result<Header, AdapterError> {
    let (block, mut receipts) = adapter.block(slot, finality).await?.into_parts();
    Ok(Header {
        link: Link {
            number: slot,
            hash: block.hash,
            parent_number: block.parent_slot,
            parent_hash: block.parent_hash,
            time: block.time,
        },
        receipt: receipts.remove(0),
    })
}

/// The first block at or after `slot`; `None` when the chain hasn't got that far.
async fn header_from<T: Transport>(
    adapter: &SolanaAdapter<T>,
    slot: u64,
    finality: &str,
) -> Result<Option<Header>, AdapterError> {
    let found = adapter.first_slot_with_block(slot, finality).await?;
    match found.into_parts().0 {
        Some(slot) => header(adapter, slot, finality).await.map(Some),
        None => Ok(None),
    }
}

/// The two blocks a time falls between: the last one before it and the first one at or after it.
/// The second names the first as its parent, so nothing lies between them.
async fn around<T: Transport>(
    adapter: &SolanaAdapter<T>,
    time: i64,
    earlier: Option<Header>,
    head: Header,
    finality: &str,
) -> Result<(Header, Header), FetchError> {
    let mut low = earlier;
    let mut high = head;
    let mut landed_low = false;
    for step in 0.. {
        if let Some(low) = &low
            && high.link.parent_number == low.link.number
        {
            return Ok((low.clone(), high));
        }
        if high.link.number == 0 {
            return Err(FetchError::Usage(
                "that time is before the chain's first block".into(),
            ));
        }
        let floor = low.as_ref().map_or(0, |low| low.link.number + 1);
        let span = high.link.number - floor;
        let next = if span <= 4 {
            None
        } else if step > 60 {
            Some(floor + span / 2)
        } else {
            // From the nearer end, at two and a half slots a second, aiming a little past the
            // time on the side the last read didn't land on: both ends then close in.
            let below = high.time()? - time;
            let above = low
                .as_ref()
                .map(|low| low.time().map(|t| time - t))
                .transpose()?;
            let (aim, away) = match above {
                Some(above) if above < below => (floor.saturating_add(slots(above)), above),
                _ => (high.link.number.saturating_sub(slots(below)), below),
            };
            let past = slots(away) / 8 + 4;
            let aim = if landed_low {
                aim.saturating_add(past)
            } else {
                aim.saturating_sub(past)
            };
            Some(aim.clamp(floor, high.link.number - 1))
        };
        let found = match next {
            Some(slot) => header_from(adapter, slot, finality).await?,
            None => None,
        };
        let block = match found.filter(|found| found.link.number < high.link.number) {
            Some(block) => block,
            // Nothing between there and the later block: what's before it is its parent.
            None => header(adapter, high.link.parent_number, finality).await?,
        };
        landed_low = block.time()? < time;
        if landed_low {
            low = Some(block);
        } else {
            high = block;
        }
    }
    unreachable!("the span shrinks at every step")
}

fn slots(seconds: i64) -> u64 {
    u64::try_from(seconds).unwrap_or(0).saturating_mul(5) / 2
}

/// Why a read failed, as a case may keep it. The endpoint's own words stay on the terminal: they
/// can name an account or a key.
fn kept(error: &AdapterError) -> String {
    let text = error.to_string();
    match text.split_once("JSON-RPC ") {
        Some((kind, rest)) => {
            let code = rest.split(':').next().unwrap_or("?");
            format!("{kind}JSON-RPC {code}")
        }
        None => text,
    }
}

pub(crate) type Running<'a, O> = Vec<(u64, Pin<Box<dyn Future<Output = O> + 'a>>)>;

/// Waits for whichever read finishes first and takes it out.
pub(crate) async fn first_done<O>(running: &mut Running<'_, O>) -> Option<(u64, O)> {
    poll_fn(|context| {
        if running.is_empty() {
            return Poll::Ready(None);
        }
        for i in 0..running.len() {
            if let Poll::Ready(output) = running[i].1.as_mut().poll(context) {
                let (slot, _) = running.remove(i);
                return Poll::Ready(Some((slot, output)));
            }
        }
        Poll::Pending
    })
    .await
}

/// A window being read: what's there, and what went wrong.
struct Reading {
    folder: WindowFolder,
    from: Bound,
    to: Bound,
    closing: Option<Header>,
    blocks: BTreeMap<u64, BlockRecord>,
    /// What the node says it has.
    listed: BTreeSet<u64>,
    why: BTreeMap<u64, String>,
}

impl Reading {
    /// Slots that hold a block nobody has read: listed by the node, or named by a later block.
    fn wanted(&self) -> BTreeSet<u64> {
        let closing = self.closing.as_ref().map(|header| &header.link);
        let settled = settle(&self.from, &self.to, &self.blocks, closing, &self.why);
        self.listed
            .iter()
            .copied()
            .chain(settled.parents_missing)
            .filter(|slot| !self.blocks.contains_key(slot))
            .collect()
    }

    /// Writes `window.json` as things stand.
    fn save(&self) -> Result<WindowRecord, FetchError> {
        let mut why = self.why.clone();
        for slot in self.wanted() {
            why.entry(slot).or_insert_with(|| "not read yet".into());
        }
        let closing = match &self.closing {
            Some(header) => Some((header.link.clone(), header.digest()?)),
            None => None,
        };
        let window = WindowRecord::new(
            self.from.clone(),
            self.to.clone(),
            &self.blocks,
            closing,
            &why,
        );
        self.folder.write_summary(&window)?;
        Ok(window)
    }
}

/// Reads `[from, to)` into the case, carrying on from what an earlier run left there.
pub async fn fetch_window<T: Transport>(
    adapter: &SolanaAdapter<T>,
    case: &CaseFolder,
    args: &WindowArgs,
    finality: &str,
    out: &mut dyn Write,
) -> Result<Summary, FetchError> {
    let mut summary = Summary::default();
    let (from, to, closing) = bounds(adapter, case, args, finality, &mut summary, out).await?;
    let folder = case.window(
        ChainKind::Solana,
        adapter.network(),
        finality,
        from.number,
        to.number,
    )?;
    let asked = to.number - from.number;
    writeln!(
        out,
        "Window {} to {}: {asked} slots, in {}.",
        from.number,
        to.number,
        folder.path()
    )?;
    let mut reading = Reading {
        folder,
        from,
        to,
        closing,
        blocks: BTreeMap::new(),
        listed: BTreeSet::new(),
        why: BTreeMap::new(),
    };
    for slot in reading.folder.block_numbers()? {
        match reading.folder.read_block(slot) {
            Ok(Some(block)) if block.decoder == DECODER => {
                reading.blocks.insert(slot, block);
            }
            Ok(_) => writeln!(out, "  {slot}: made by another decoder, reading it again")?,
            Err(e) => writeln!(out, "  {slot}: {e}, reading it again")?,
        }
    }
    if !reading.blocks.is_empty() {
        writeln!(out, "  {} blocks are there already", reading.blocks.len())?;
    }
    let (first, end) = (reading.from.number, reading.to.number);
    match adapter.slots_with_blocks(first, end, finality).await {
        Ok(read) => reading.listed = read.into_parts().0.into_iter().collect(),
        // The closing block still names what came before it, one block at a time.
        Err(e) => writeln!(out, "  the node gave no list of its blocks: {e}")?,
    }
    read_blocks(adapter, &mut reading, args, finality, out).await?;
    report(&reading, &reading.save()?, &mut summary, out)?;
    Ok(summary)
}

/// Turns the two moments into slots, and finds the block that closes the window. The headers that
/// place a time, and the closing one, are kept as receipts.
async fn bounds<T: Transport>(
    adapter: &SolanaAdapter<T>,
    case: &CaseFolder,
    args: &WindowArgs,
    finality: &str,
    summary: &mut Summary,
    out: &mut dyn Write,
) -> Result<(Bound, Bound, Option<Header>), FetchError> {
    let timed = |moment: &Moment| matches!(moment, Moment::Time(_));
    let head = if timed(&args.from) || timed(&args.to) {
        let anchor = adapter.anchor(finality).await?.into_parts().0;
        Some(header(adapter, anchor.number, finality).await?)
    } else {
        None
    };
    let mut keep = Vec::new();
    let mut earlier: Option<Header> = None;
    let mut closing = None;
    let mut found = Vec::new();
    for moment in [&args.from, &args.to] {
        let bound = match (moment, &head) {
            (Moment::Time(time), Some(head)) => {
                if head.time()? < *time {
                    return Err(FetchError::Usage(format!(
                        "the newest finalized block is {}, from before that time: try again later",
                        head.link.number
                    )));
                }
                let hint = match earlier.take() {
                    Some(at) if at.time()? < *time => Some(at),
                    _ => None,
                };
                let (before, at) = around(adapter, *time, hint, head.clone(), finality).await?;
                let bound = Bound {
                    number: at.link.number,
                    time: Some(*time),
                    receipts: vec![before.digest()?, at.digest()?],
                };
                keep.extend([before.receipt, at.receipt.clone()]);
                closing = Some(at.clone());
                earlier = Some(at);
                bound
            }
            (Moment::Time(_), None) => unreachable!("the head is read when a time is given"),
            (Moment::Slot(slot), _) => {
                closing = None;
                Bound::slot(*slot)
            }
        };
        found.push(bound);
    }
    let (to, from) = (found.remove(1), found.remove(0));
    if from.number >= to.number {
        return Err(FetchError::Usage(
            "no block lies in that window: `--to` must come after `--from`".into(),
        ));
    }
    if to.number - from.number > LONGEST {
        return Err(FetchError::Usage(format!(
            "that window is {} slots; one window holds at most {LONGEST}",
            to.number - from.number
        )));
    }
    // A time's own block closes the window; for a slot, it has to be found.
    if closing.is_none() {
        match header_from(adapter, to.number, finality).await {
            Ok(Some(header)) => {
                keep.push(header.receipt.clone());
                closing = Some(header);
            }
            Ok(None) => writeln!(
                out,
                "  the chain has no finalized block at {} or after it yet",
                to.number
            )?,
            Err(e) => writeln!(out, "  gap  the block after the window: {e}")?,
        }
    }
    write_receipts(case, &keep, summary, &mut |step| {
        Ok(writeln!(out, "{step}")?)
    })?;
    Ok((from, to, closing))
}

async fn read_blocks<T: Transport>(
    adapter: &SolanaAdapter<T>,
    reading: &mut Reading,
    args: &WindowArgs,
    finality: &str,
    out: &mut dyn Write,
) -> Result<(), FetchError> {
    let budget = usize::try_from(args.max_blocks).unwrap_or(usize::MAX);
    let parallel = usize::try_from(args.parallel).unwrap_or(1).max(1);
    let (mut read, mut bytes, mut failures) = (0usize, 0u64, 0usize);
    let mut tries: BTreeMap<u64, u8> = BTreeMap::new();
    let mut running: Running<_> = Vec::new();
    // Each round reads what's wanted, and a failed read once more. A round's blocks can name others.
    loop {
        let mut round: BTreeSet<u64> = reading.wanted();
        round.retain(|slot| tries.get(slot).copied().unwrap_or(0) < 2);
        let left = budget - read;
        let rest = if failures >= FAILURES_IN_A_ROW {
            Some("not asked for: the endpoint had stopped answering".to_string())
        } else if left == 0 {
            Some(format!(
                "left for the next run: this one stopped at {budget} blocks"
            ))
        } else {
            None
        };
        if let Some(rest) = rest {
            for slot in round {
                reading.why.entry(slot).or_insert_with(|| rest.clone());
            }
            return Ok(());
        }
        if round.is_empty() {
            return Ok(());
        }
        reading.save()?;
        let goal = read + round.len().min(left);
        writeln!(
            out,
            "  reading {} blocks, {parallel} at a time",
            round.len().min(left)
        )?;
        let mut next = round.into_iter();
        loop {
            while running.len() < parallel
                && read + running.len() < budget
                && failures < FAILURES_IN_A_ROW
                && let Some(slot) = next.next()
            {
                *tries.entry(slot).or_default() += 1;
                running.push((slot, Box::pin(adapter.block_transfers(slot, finality))));
            }
            let Some((slot, answer)) = first_done(&mut running).await else {
                break;
            };
            match answer {
                Ok(answer) => {
                    let (block, receipts) = answer.into_parts();
                    let record = reading.folder.write_block(&block, &receipts[0])?;
                    bytes += receipts[0].raw.len() as u64;
                    reading.blocks.insert(slot, record);
                    reading.why.remove(&slot);
                    read += 1;
                    failures = 0;
                    // At every block, so a run that's cut off leaves a summary that's true.
                    reading.save()?;
                    if read.is_multiple_of(EVERY) || read == goal {
                        writeln!(
                            out,
                            "  {read} of {goal} blocks, {} MB of answers so far",
                            bytes / 1_000_000
                        )?;
                        out.flush()?;
                    }
                }
                Err(e) => {
                    writeln!(out, "  gap  block {slot}: {e}")?;
                    reading.why.insert(slot, kept(&e));
                    failures += 1;
                }
            }
        }
    }
}

/// `[from, to)` as a reader counts it, both ends included.
pub(crate) fn slots_text(from: u64, to: u64) -> String {
    if to - from == 1 {
        format!("slot {from}")
    } else {
        format!("slots {from} to {}", to - 1)
    }
}

fn report(
    reading: &Reading,
    window: &WindowRecord,
    summary: &mut Summary,
    out: &mut dyn Write,
) -> Result<(), FetchError> {
    let settled = &window.settled;
    writeln!(
        out,
        "{} slots: {} blocks read, {} proved empty, {} not read.",
        window.slots(),
        settled.read,
        settled.skipped,
        window.not_read()
    )?;
    writeln!(
        out,
        "{} transfers in {} transactions; {} transactions failed and moved nothing.",
        window.transfers, window.transactions, window.failed
    )?;
    if window.unstated > 0 {
        writeln!(
            out,
            "{} transactions also moved SOL that no transfer states (each block's file counts them).",
            window.unstated
        )?;
    }
    for gap in &settled.gaps {
        let slots = slots_text(gap.from, gap.to);
        summary.incomplete.push(format!("{slots}: {}", gap.why));
    }
    for (slot, block) in &reading.blocks {
        for tx in &block.undecoded {
            summary.incomplete.push(format!(
                "transaction {} in block {slot} couldn't be decoded: {}",
                tx.id.0, tx.why
            ));
        }
    }
    if !summary.incomplete.is_empty() {
        writeln!(out, "Not covered:")?;
        for line in &summary.incomplete {
            writeln!(out, "  {line}")?;
        }
        if window.not_read() > 0 {
            writeln!(out, "Run the same command again to carry on from here.")?;
        }
    }
    writeln!(out, "Summary in {}/window.json.", reading.folder.path())?;
    Ok(())
}
