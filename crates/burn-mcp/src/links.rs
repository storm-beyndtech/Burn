//! `burn-mcp propose-links` (ADR-054): links that another program worked out from one of the
//! case's windows, brought in as proposals. A person picks the addresses, and nothing is added to
//! the case's own records but what the chain says when each payment is read again.
//!
//! It goes through the harness's own tools, `chain_transaction` and `propose_finding`, so the
//! budget, the run log and the rules on proposals are the ones an agent has.

use std::collections::BTreeSet;
use std::fs;
use std::io::{self, Write};
use std::path::{Path, PathBuf};

use burn_chain_solana::Transport;
use burn_core::case::{Gap, WINDOW_COLUMNS, WindowFolder, WindowRecord};
use burn_core::receipt::{Json, parse};

use crate::server::Server;
use crate::tools::{self, transfers};
use crate::value::{is_address, is_signature, list, object, text};

/// The version of the links format this reads.
const VERSION: &str = "1";
/// How many proposals one run makes unless it's told otherwise, and the most it can be told.
pub const DEFAULT_LIMIT: usize = 20;
pub const MOST: usize = 50;

/// Which links to bring in. A link is taken when either list names it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Pick {
    pub links: PathBuf,
    /// Addresses that were paid.
    pub wallets: Vec<String>,
    /// Addresses that paid.
    pub payers: Vec<String>,
    pub limit: usize,
}

/// What a run did.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct Done {
    pub proposed: usize,
    /// The case had a proposal on that payment already.
    pub there: usize,
    /// Links that didn't become a proposal, with the reason.
    pub refused: usize,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Kind {
    Funded,
    FeePaid,
}

/// One line of the links file, with every field checked for its shape.
#[derive(Debug, Clone, PartialEq, Eq)]
struct Link {
    kind: Kind,
    source: String,
    target: String,
    lamports: u64,
    signature: String,
    slot: u64,
    instruction: String,
    limits: Option<Limits>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct Limits {
    not_read: u64,
    unstated: u64,
    undecoded: u64,
    spending: bool,
}

struct File {
    window: String,
    least: u64,
    gaps: Vec<(u64, u64)>,
    links: Vec<Link>,
}

fn get<'a>(value: &'a Json, name: &str) -> Option<&'a Json> {
    match value {
        Json::Object(fields) => fields.get(name),
        _ => None,
    }
}

fn string<'a>(value: &'a Json, name: &str) -> Option<&'a str> {
    match get(value, name)? {
        Json::String(s) => Some(s),
        _ => None,
    }
}

fn number(value: &Json, name: &str) -> Option<u64> {
    match get(value, name)? {
        Json::Number(n) => n.parse().ok(),
        _ => None,
    }
}

fn is_position(s: &str) -> bool {
    !s.is_empty() && s.len() <= 12 && s.bytes().all(|b| b.is_ascii_digit() || b == b'.')
}

impl Link {
    fn from(value: &Json) -> Option<Self> {
        let kind = match string(value, "relationship")? {
            "FUNDED_BY" => Kind::Funded,
            "FEE_PAID_BY" => Kind::FeePaid,
            _ => return None,
        };
        let proof = get(value, "provenance")?;
        let limits = match get(value, "limits") {
            None => None,
            Some(limits) => Some(Limits {
                not_read: number(limits, "slots_not_read")?,
                unstated: number(limits, "transactions_unstated")?,
                undecoded: number(limits, "transactions_undecoded")?,
                spending: match get(limits, "seen_spending_before")? {
                    Json::Bool(b) => *b,
                    _ => return None,
                },
            }),
        };
        let link = Self {
            kind,
            source: string(value, "source")?.into(),
            target: string(value, "target")?.into(),
            lamports: number(value, "amount").unwrap_or(0),
            signature: string(proof, "signature")?.into(),
            slot: number(proof, "slot")?,
            instruction: string(proof, "instruction").unwrap_or("").into(),
            limits,
        };
        let sound = is_address(&link.source)
            && is_address(&link.target)
            && is_signature(&link.signature)
            // A funding link without its payment or its limits can't be said honestly.
            && (kind == Kind::FeePaid
                || (link.lamports > 0 && link.limits.is_some() && is_position(&link.instruction)));
        sound.then_some(link)
    }

    /// Whether a transfer is the one this link rests on.
    fn rests_on(&self, row: &Payment) -> bool {
        row.signature == self.signature
            && row.from == self.sender()
            && match self.kind {
                Kind::Funded => {
                    row.to == self.source
                        && row.lamports == self.lamports.to_string()
                        && row.instruction == self.instruction
                }
                // The sender signed: it sent SOL in an instruction of the transaction itself.
                Kind::FeePaid => {
                    row.fee_payer == self.target
                        && !row.instruction.contains('.')
                        && row.lamports.parse().is_ok_and(|n: u64| n > 0)
                }
            }
    }

    fn sender(&self) -> &str {
        match self.kind {
            Kind::Funded => &self.target,
            Kind::FeePaid => &self.source,
        }
    }
}

/// The parts of a transfer that a link rests on.
struct Payment<'a> {
    signature: &'a str,
    from: &'a str,
    to: &'a str,
    lamports: &'a str,
    fee_payer: &'a str,
    instruction: &'a str,
}

fn read_links(path: &Path) -> Result<File, String> {
    let bytes = fs::read(path).map_err(|e| format!("the links can't be read: {e}"))?;
    let mut window = None;
    let mut summary = None;
    let mut links = Vec::new();
    for (i, line) in bytes
        .split(|b| *b == b'\n')
        .enumerate()
        .filter(|(_, line)| !line.is_empty())
    {
        let odd = || format!("line {} of the links isn't one this version reads", i + 1);
        let value = parse(line).map_err(|_| odd())?;
        if summary.is_some() {
            return Err("the links go on after their summary".into());
        }
        match (string(&value, "type"), &window) {
            (Some("window"), None) => {
                if get(&value, "version") != Some(&Json::Number(VERSION.into())) {
                    return Err(odd());
                }
                window = Some((
                    string(&value, "window").ok_or_else(odd)?.to_string(),
                    number(&value, "min_lamports").ok_or_else(odd)?,
                ));
            }
            (Some("link"), Some(_)) => links.push(Link::from(&value).ok_or_else(odd)?),
            (Some("summary"), Some(_)) => {
                let Some(Json::Array(gaps)) = get(&value, "gaps") else {
                    return Err(odd());
                };
                let gaps = gaps
                    .iter()
                    .map(|gap| Some((number(gap, "from")?, number(gap, "to")?)))
                    .collect::<Option<Vec<_>>>();
                summary = Some(gaps.ok_or_else(odd)?);
            }
            _ => return Err(odd()),
        }
    }
    let (Some((window, least)), Some(gaps)) = (window, summary) else {
        return Err(
            "the links have no summary, so they were cut off: run the program that made them again"
                .into(),
        );
    };
    Ok(File {
        window,
        least,
        gaps,
        links,
    })
}

/// Gaps that touch, as one: two readers can give different reasons for the same slots.
fn joined(gaps: impl Iterator<Item = (u64, u64)>) -> Vec<(u64, u64)> {
    let mut out: Vec<(u64, u64)> = Vec::new();
    for (from, to) in gaps {
        match out.last_mut() {
            Some(last) if last.1 == from => last.1 = to,
            _ => out.push((from, to)),
        }
    }
    out
}

/// Whether the case's window states the payment. The block's table has to be the one its record
/// names.
fn window_states(case: &Path, window: &WindowFolder, link: &Link) -> Result<bool, String> {
    let odd = |e: &dyn std::fmt::Display| format!("block {} of the window: {e}", link.slot);
    if window.read_block(link.slot).map_err(|e| odd(&e))?.is_none() {
        return Ok(false);
    }
    let path = case
        .join(window.path())
        .join(format!("blocks/{}.csv", link.slot));
    let table = fs::read_to_string(path).map_err(|e| odd(&e))?;
    Ok(table.lines().skip(1).any(|line| {
        let fields: Vec<&str> = line.split(',').collect();
        fields.len() == WINDOW_COLUMNS.len()
            && link.rests_on(&Payment {
                signature: fields[0],
                from: fields[2],
                to: fields[3],
                lamports: fields[4],
                fee_payer: fields[8],
                instruction: fields[9],
            })
    }))
}

fn sol(lamports: u64) -> String {
    let (whole, part) = (lamports / 1_000_000_000, lamports % 1_000_000_000);
    let part = format!("{part:09}");
    let part = part.trim_end_matches('0');
    if part.is_empty() {
        format!("{whole} SOL")
    } else {
        format!("{whole}.{part} SOL")
    }
}

fn some(n: u64, one: &str, many: &str) -> String {
    format!("{n} {}", if n == 1 { one } else { many })
}

/// The finding in Burn's own words. It claims what the window shows and names what it can't.
fn statement(link: &Link, window: &WindowRecord, least: u64) -> String {
    let (source, target) = (&link.source, &link.target);
    let (first, last) = (window.from.number, window.to.number - 1);
    let Some(limits) = link.limits.filter(|_| link.kind == Kind::Funded) else {
        return format!(
            "{target} paid the fee of a transaction in which {source} signed and sent SOL (slot {}). \
             It doesn't show who controls either address.",
            link.slot
        );
    };
    let mut said = format!(
        "In slots {first} to {last}, the earliest payment to {source} that was read is {} from \
         {target}, in slot {}.",
        sol(link.lamports),
        link.slot
    );
    if least > 1 {
        said += &format!(" Payments under {least} lamports were left out.");
    }
    if limits.spending {
        said += &format!(
            " {source} was already spending SOL before it, so this isn't its first money."
        );
    } else {
        said +=
            " It may not be the address's first money: nothing before the window was looked at.";
    }
    let mut unseen = Vec::new();
    if limits.not_read > 0 {
        unseen.push(some(
            limits.not_read,
            "slot that wasn't read",
            "slots that weren't read",
        ));
    }
    if limits.unstated > 0 {
        unseen.push(some(
            limits.unstated,
            "transaction that moved SOL without saying to whom",
            "transactions that moved SOL without saying to whom",
        ));
    }
    if limits.undecoded > 0 {
        unseen.push(some(
            limits.undecoded,
            "transaction that couldn't be decoded",
            "transactions that couldn't be decoded",
        ));
    }
    if !unseen.is_empty() {
        said += &format!(
            " An earlier payment could be in {}, up to that slot.",
            unseen.join(", or in ")
        );
    }
    said + " It doesn't show who controls either address."
}

/// The receipts and subjects of the proposals the case holds, decided or not.
fn held(case: &Path) -> io::Result<BTreeSet<(String, String)>> {
    let mut held = BTreeSet::new();
    let entries = match fs::read_dir(case.join("proposals")) {
        Ok(entries) => entries,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(held),
        Err(e) => return Err(e),
    };
    for entry in entries {
        if let Ok(proposal) = parse(&fs::read(entry?.path())?)
            && let (Some(subjects), Some(receipts)) =
                (get(&proposal, "subjects"), get(&proposal, "receipts"))
        {
            held.insert((subjects.to_canonical(), receipts.to_canonical()));
        }
    }
    Ok(held)
}

/// Brings the picked links into the case as proposals. An `Err` means that nothing was proposed.
pub async fn propose_links<T: Transport>(
    server: &mut Server<T>,
    pick: &Pick,
    out: &mut dyn Write,
) -> Result<Done, String> {
    let file = read_links(&pick.links)?;
    let case = server.config.case.clone();
    let windows = server
        .folder
        .windows()
        .map_err(|e| format!("the case's windows can't be read: {e}"))?;
    let path = format!("windows/{}", file.window);
    let (folder, window) = windows
        .into_iter()
        .find(|(folder, _)| folder.path() == path)
        .ok_or("the case doesn't hold the window these links were worked out from")?;
    let range = |gap: &Gap| (gap.from, gap.to);
    if joined(window.settled.gaps.iter().map(range)) != joined(file.gaps.iter().copied()) {
        return Err(
            "the window has changed since these links were worked out: run the program that made them again"
                .into(),
        );
    }
    let picked: Vec<_> = file
        .links
        .iter()
        .filter(|link| pick.wallets.contains(&link.source) || pick.payers.contains(&link.target))
        .collect();
    if picked.len() > pick.limit {
        return Err(format!(
            "{} links match, and this run may propose {}: pick fewer addresses, or raise --limit (at most {MOST})",
            picked.len(),
            pick.limit
        ));
    }
    let mut done = Done::default();
    let said = |e: io::Error| format!("writing: {e}");
    for link in picked {
        let who = format!("{} from {}", link.source, link.target);
        match propose(server, &case, &folder, &window, file.least, link).await {
            Ok(Some(id)) => {
                done.proposed += 1;
                writeln!(out, "  new   {id}  {who}").map_err(said)?;
            }
            Ok(None) => {
                done.there += 1;
                writeln!(out, "  there already  {who}").map_err(said)?;
            }
            Err(why) => {
                done.refused += 1;
                writeln!(out, "  not proposed  {who}: {why}").map_err(said)?;
            }
        }
    }
    writeln!(
        out,
        "{} proposed, {} there already, {} not proposed. A person accepts or rejects each.",
        done.proposed, done.there, done.refused
    )
    .map_err(said)?;
    Ok(done)
}

/// One link: the window has to state the payment, and so does the chain when it's read again.
/// `None` when the case has the proposal already.
async fn propose<T: Transport>(
    server: &mut Server<T>,
    case: &Path,
    folder: &WindowFolder,
    window: &WindowRecord,
    least: u64,
    link: &Link,
) -> Result<Option<String>, String> {
    if !window_states(case, folder, link)? {
        return Err("the case's window doesn't state that payment".into());
    }
    let tool = |name| tools::find(name).ok_or("a tool is missing");
    let read = object([("signature", text(&link.signature))]);
    let read = server.call(tool("chain_transaction")?, read).await;
    if !read.result.answered() {
        return Err(read.reason.unwrap_or_default());
    }
    let observed = transfers::read(case).map_err(|e| e.to_string())?;
    let row = observed.rows.iter().find(|row| {
        link.rests_on(&Payment {
            signature: &row.signature,
            from: &row.from,
            to: &row.to,
            lamports: &row.lamports,
            fee_payer: &row.fee_payer,
            instruction: &row.instruction,
        })
    });
    let row = row.ok_or("the chain doesn't state that payment")?;
    let subjects = list([text(&link.source), text(&link.target)]);
    let receipts = list([text(&row.receipt)]);
    let key = (subjects.to_canonical(), receipts.to_canonical());
    if held(case)
        .map_err(|e| format!("the case's proposals can't be read: {e}"))?
        .contains(&key)
    {
        return Ok(None);
    }
    let finding = object([
        ("tier", text("derived")),
        ("statement", text(&statement(link, window, least))),
        // The statement says no more than the window shows. This isn't a likelihood that the payer
        // stands behind the address, and the statement says that it doesn't show that.
        ("confidence", Json::Number("1".into())),
        ("subjects", subjects),
        ("receipts", receipts),
    ]);
    let made = server.call(tool("propose_finding")?, finding).await;
    match made.produced.first() {
        Some(id) if made.result.answered() => Ok(Some(id.clone())),
        _ => Err(made.reason.unwrap_or_default()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn writes_lamports_as_sol_exactly() {
        assert_eq!(sol(1), "0.000000001 SOL");
        assert_eq!(sol(1_500_000_000), "1.5 SOL");
        assert_eq!(sol(20_000_000_000), "20 SOL");
    }

    /// No recorded transaction has another wallet paying its sender's fee, so this is by hand.
    #[test]
    fn a_fee_link_needs_a_sender_that_signed() {
        let link = Link {
            kind: Kind::FeePaid,
            source: "sender".into(),
            target: "sponsor".into(),
            lamports: 0,
            signature: "tx".into(),
            slot: 7,
            instruction: String::new(),
            limits: None,
        };
        let row = |instruction, lamports, fee_payer| Payment {
            signature: "tx",
            from: "sender",
            to: "other",
            lamports,
            fee_payer,
            instruction,
        };
        assert!(link.rests_on(&row("2", "5", "sponsor")));
        assert!(!link.rests_on(&row("2.1", "5", "sponsor")));
        assert!(!link.rests_on(&row("2", "", "sponsor")));
        assert!(!link.rests_on(&row("2", "5", "sender")));
    }

    #[test]
    fn gaps_that_touch_are_one() {
        let gaps = [(1, 2), (2, 5), (7, 8)];
        assert_eq!(joined(gaps.into_iter()), [(1, 5), (7, 8)]);
    }
}
