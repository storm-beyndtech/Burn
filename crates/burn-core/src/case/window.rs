//! Windows in a case folder (ADR-053): every transfer between two slots, block by block.
//!
//! `windows/<network>-<from>-<to>/blocks/<slot>.csv` holds a block's transfers, and
//! `blocks/<slot>.json` what the block is and the table's SHA-256. The `.json` is written last,
//! so whoever sees it can read the table. `window.json` sums the window up.
//!
//! Each slot asked for is read, proved empty, or a gap. The proof is the chain's own: a block
//! names the block it was built on, so the slots between them were skipped ([`settle`]).

use std::collections::BTreeMap;
use std::fs;
use std::io;
use std::path::PathBuf;

use super::{CaseError, CaseFolder, csv_field, is_decimal, pretty, rfc3339, transfer_rows};
use crate::chain::{BlockTransfers, TxId, Undecoded};
use crate::receipt::{ChainKind, Json, Receipt, Sha256Digest, parse};

/// The window files' format version.
pub const WINDOW_VERSION: u64 = 1;

/// A window table's columns, in order: a transfer table's without `receipt`, which the block's
/// own file holds once for every row.
pub const WINDOW_COLUMNS: [&str; 11] = [
    "signature",
    "block_time",
    "from_address",
    "to_address",
    "lamports",
    "token_address",
    "units",
    "kind",
    "fee_payer",
    "instruction",
    "network",
];

/// Why a slot is a gap when nothing else is known about it.
pub const NOT_SHOWN: &str = "no block that was read shows what this slot held";

/// A block and what it was built on.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Link {
    pub number: u64,
    pub hash: String,
    pub parent_number: u64,
    pub parent_hash: String,
    /// Block time in Unix seconds, when the chain reports it.
    pub time: Option<i64>,
}

/// What a window keeps about one block, beside its table.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BlockRecord {
    pub link: Link,
    pub transactions: u64,
    pub failed: u64,
    /// Rows in the table.
    pub transfers: u64,
    pub undecoded: Vec<Undecoded>,
    pub unstated: u64,
    pub decoder: String,
    /// SHA-256 of the table. It doesn't depend on how a provider words the block.
    pub table: Sha256Digest,
    /// The digest of the read the table was made from ([`Receipt::digest`]), and when it was made.
    pub read: Sha256Digest,
    pub fetched_at: String,
}

/// One end of a window: the slot, the time that was asked for if one was, and the receipts that
/// show the slot is where that time falls.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Bound {
    pub number: u64,
    pub time: Option<i64>,
    pub receipts: Vec<Sha256Digest>,
}

impl Bound {
    pub fn slot(number: u64) -> Self {
        Self {
            number,
            time: None,
            receipts: Vec::new(),
        }
    }
}

/// An unbroken run of slots, `[from, to)`, each read or proved empty.
///
/// `time` is the stretch of time in which every block is known, half-open too. Several blocks
/// share a second, so a run that starts or ends inside one leaves that second out.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Run {
    pub from: u64,
    pub to: u64,
    pub time: Option<(i64, i64)>,
}

/// Slots nobody can say anything about, `[from, to)`, and why. Never the same as empty.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Gap {
    pub from: u64,
    pub to: u64,
    pub why: String,
}

/// What each slot of a window is.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct Settled {
    pub read: u64,
    pub skipped: u64,
    pub runs: Vec<Run>,
    pub gaps: Vec<Gap>,
    /// Slots a block was built on whose own block isn't here: they aren't empty, and are worth
    /// asking for by number.
    pub parents_missing: Vec<u64>,
}

#[derive(Clone, PartialEq)]
enum Slot {
    Unknown,
    Read,
    Skipped,
    /// Two reads that can't both be true.
    Conflict(String),
}

/// Settles every slot of `[from, to)` from the blocks that were read.
///
/// `closing` is the first block at or after the window's end: it settles the last slots. `why`
/// says what went wrong with a slot, where something did.
pub fn settle(
    from: &Bound,
    to: &Bound,
    blocks: &BTreeMap<u64, BlockRecord>,
    closing: Option<&Link>,
    why: &BTreeMap<u64, String>,
) -> Settled {
    let (first, end) = (from.number, to.number.max(from.number));
    let mut out = Settled::default();
    let mut slots = vec![Slot::Unknown; usize::try_from(end - first).unwrap_or(0)];
    let at = |number: u64| usize::try_from(number - first).unwrap_or(usize::MAX);
    for number in blocks.range(first..end).map(|(number, _)| *number) {
        slots[at(number)] = Slot::Read;
    }
    let children = blocks
        .range(first..end)
        .map(|(_, block)| &block.link)
        .chain(closing);
    for child in children {
        for number in (child.parent_number + 1).max(first)..child.number.min(end) {
            let slot = &mut slots[at(number)];
            *slot = match slot {
                Slot::Read | Slot::Conflict(_) => Slot::Conflict(format!(
                    "a block was read here, but block {} says the slot was skipped",
                    child.number
                )),
                _ => Slot::Skipped,
            };
        }
        let parent = child.parent_number;
        if !(first..end).contains(&parent) {
            continue;
        }
        match blocks.get(&parent) {
            Some(block) if block.link.hash == child.parent_hash => {}
            Some(_) => {
                slots[at(parent)] = Slot::Conflict(format!(
                    "the block read here isn't the one block {} was built on",
                    child.number
                ));
            }
            None => {
                // A block was built on it, so a claim that it was skipped can't be right either.
                slots[at(parent)] = Slot::Unknown;
                out.parents_missing.push(parent);
            }
        }
    }
    for (number, slot) in (first..end).zip(&slots) {
        let gap = match slot {
            Slot::Read | Slot::Skipped => {
                if *slot == Slot::Read {
                    out.read += 1;
                } else {
                    out.skipped += 1;
                }
                match out.runs.last_mut() {
                    Some(run) if run.to == number => run.to += 1,
                    _ => out.runs.push(Run {
                        from: number,
                        to: number + 1,
                        time: None,
                    }),
                }
                continue;
            }
            Slot::Conflict(text) => text.clone(),
            Slot::Unknown => match why.get(&number) {
                Some(text) => text.clone(),
                None if out.parents_missing.contains(&number) => {
                    "a later block was built on this one, and it wasn't read".into()
                }
                None => NOT_SHOWN.into(),
            },
        };
        match out.gaps.last_mut() {
            Some(last) if last.to == number && last.why == gap => last.to += 1,
            _ => out.gaps.push(Gap {
                from: number,
                to: number + 1,
                why: gap,
            }),
        }
    }
    for run in &mut out.runs {
        let mut inside = blocks.range(run.from..run.to).map(|(_, b)| b.link.time);
        let earliest = inside.next().flatten();
        let latest = inside.next_back().unwrap_or(earliest);
        let start = match from.time {
            Some(time) if run.from == first => Some(time),
            // Blocks before this run may share its first block's second.
            _ => earliest.map(|time| time + 1),
        };
        let stop = match (to.time, closing) {
            (Some(time), _) if run.to == end => Some(time),
            (None, Some(closing)) if run.to == end => closing.time,
            _ => latest,
        };
        run.time = start.zip(stop).filter(|(start, stop)| start < stop);
    }
    out
}

/// A window as `window.json` states it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WindowRecord {
    pub from: Bound,
    pub to: Bound,
    /// The first block at or after the window's end, with its receipt.
    pub closing: Option<(Link, Sha256Digest)>,
    pub settled: Settled,
    pub transactions: u64,
    pub failed: u64,
    pub transfers: u64,
    pub undecoded: u64,
    pub unstated: u64,
}

impl WindowRecord {
    /// Sums the blocks up. The same blocks give the same record, whatever order they came in.
    pub fn new(
        from: Bound,
        to: Bound,
        blocks: &BTreeMap<u64, BlockRecord>,
        closing: Option<(Link, Sha256Digest)>,
        why: &BTreeMap<u64, String>,
    ) -> Self {
        let mut settled = settle(&from, &to, blocks, closing.as_ref().map(|(l, _)| l), why);
        // A lead for the reader of the chain, not a statement: the gaps say what's missing.
        settled.parents_missing.clear();
        let sum = |count: &dyn Fn(&BlockRecord) -> u64| blocks.values().map(count).sum();
        Self {
            from,
            to,
            closing,
            settled,
            transactions: sum(&|b| b.transactions),
            failed: sum(&|b| b.failed),
            transfers: sum(&|b| b.transfers),
            undecoded: sum(&|b| b.undecoded.len() as u64),
            unstated: sum(&|b| b.unstated),
        }
    }

    /// Whether these blocks give this record: the same slots read, proved empty and missing, and
    /// the same counts. The reasons for the gaps are taken as stated.
    pub fn follows_from(&self, blocks: &BTreeMap<u64, BlockRecord>) -> bool {
        let gaps = self.settled.gaps.iter();
        let why = gaps
            .flat_map(|gap| (gap.from..gap.to).map(|slot| (slot, gap.why.clone())))
            .collect();
        *self
            == Self::new(
                self.from.clone(),
                self.to.clone(),
                blocks,
                self.closing.clone(),
                &why,
            )
    }

    pub fn slots(&self) -> u64 {
        self.to.number - self.from.number
    }

    /// How many slots nothing is known about.
    pub fn not_read(&self) -> u64 {
        self.settled.gaps.iter().map(|gap| gap.to - gap.from).sum()
    }
}

/// One window's folder.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WindowFolder {
    case: PathBuf,
    /// Relative to the case folder, with forward slashes.
    dir: String,
    pub chain: ChainKind,
    pub network: String,
    pub finality: String,
}

impl CaseFolder {
    /// The folder for a window of `[from, to)`. The same bounds always name the same folder, so a
    /// later run finds what an earlier one read.
    pub fn window(
        &self,
        chain: ChainKind,
        network: &str,
        finality: &str,
        from: u64,
        to: u64,
    ) -> Result<WindowFolder, CaseError> {
        let plain = |c: char| c.is_ascii_alphanumeric() || c == '-' || c == '_';
        if network.is_empty() || !network.chars().all(plain) {
            return Err(CaseError::Invalid {
                path: "windows/".into(),
                why: format!("the network {network:?} can't name a folder"),
            });
        }
        Ok(WindowFolder {
            case: self.root.clone(),
            dir: format!("windows/{network}-{from}-{to}"),
            chain,
            network: network.into(),
            finality: finality.into(),
        })
    }

    /// The windows in the case that have a `window.json`, sorted by folder name.
    pub fn windows(&self) -> Result<Vec<(WindowFolder, WindowRecord)>, CaseError> {
        let entries = match fs::read_dir(self.root.join("windows")) {
            Ok(entries) => entries,
            Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
            Err(e) => return Err(e.into()),
        };
        let mut names = Vec::new();
        for entry in entries {
            let entry = entry?;
            if entry.path().join("window.json").is_file()
                && let Some(name) = entry.file_name().to_str()
            {
                names.push(name.to_string());
            }
        }
        names.sort();
        names
            .into_iter()
            .map(|name| WindowFolder::open(self, format!("windows/{name}")))
            .collect()
    }
}

impl WindowFolder {
    /// The folder's path, relative to the case.
    pub fn path(&self) -> &str {
        &self.dir
    }

    fn open(case: &CaseFolder, dir: String) -> Result<(Self, WindowRecord), CaseError> {
        let path = format!("{dir}/window.json");
        let file = File::read(case, &path)?;
        let folder = Self {
            case: case.root.clone(),
            dir,
            chain: file.chain()?,
            network: file.text("network")?,
            finality: file.text("finality")?,
        };
        let record = window_from(&file)?;
        let named = format!(
            "windows/{}-{}-{}",
            folder.network, record.from.number, record.to.number
        );
        if named != folder.dir {
            return Err(file.invalid("names other bounds than its folder does"));
        }
        Ok((folder, record))
    }

    /// Writes a block's table, then its record. A block that's there is replaced: call this only
    /// for one that isn't, or that [`WindowFolder::read_block`] found unsound.
    pub fn write_block<T, X, C>(
        &self,
        block: &BlockTransfers<T, X, C>,
        receipt: &Receipt,
    ) -> Result<BlockRecord, CaseError> {
        let (record, table) = self.record(block, receipt)?;
        let [csv, json] = self.block_paths(block.number);
        fs::create_dir_all(self.case.join(&self.dir).join("blocks"))?;
        // The record vouches for the table, so an old one goes first.
        match fs::remove_file(self.case.join(&json)) {
            Err(e) if e.kind() != io::ErrorKind::NotFound => return Err(e.into()),
            _ => {}
        }
        self.write(&csv, table.as_bytes())?;
        self.write(&json, pretty(&self.block_json(&record)).as_bytes())?;
        Ok(record)
    }

    /// What [`WindowFolder::write_block`] would keep about a block, and its table.
    pub fn record<T, X, C>(
        &self,
        block: &BlockTransfers<T, X, C>,
        receipt: &Receipt,
    ) -> Result<(BlockRecord, String), CaseError> {
        let mut table = WINDOW_COLUMNS.join(",");
        table.push('\n');
        let mut transfers = 0;
        for tx in &block.transactions {
            for row in transfer_rows(tx, &self.network) {
                table.push_str(&row.each_ref().map(|field| csv_field(field)).join(","));
                table.push('\n');
                transfers += 1;
            }
        }
        let record = BlockRecord {
            link: Link {
                number: block.number,
                hash: block.hash.clone(),
                parent_number: block.parent_number,
                parent_hash: block.parent_hash.clone(),
                time: block.time,
            },
            transactions: block.total,
            failed: block.failed,
            transfers,
            undecoded: block.undecoded.clone(),
            unstated: block.unstated,
            decoder: block.decoder.into(),
            table: Sha256Digest::of(table.as_bytes()),
            read: receipt.digest()?,
            fetched_at: receipt.fetched_at.clone(),
        };
        Ok((record, table))
    }

    /// Reads a block's record back and checks its table against it. `None` when the block isn't
    /// there.
    pub fn read_block(&self, number: u64) -> Result<Option<BlockRecord>, CaseError> {
        let record = self.read_record(number)?;
        if let Some(record) = &record {
            self.check_table(record)?;
        }
        Ok(record)
    }

    /// Reads a block's record back without looking at its table.
    pub fn read_record(&self, number: u64) -> Result<Option<BlockRecord>, CaseError> {
        let [_, json] = self.block_paths(number);
        let file = match File::read(&CaseFolder::new(&self.case), &json) {
            Err(CaseError::Io(e)) if e.kind() == io::ErrorKind::NotFound => return Ok(None),
            other => other?,
        };
        let record = block_from(&file)?;
        if record.link.number != number {
            return Err(file.invalid("holds another block than its name says"));
        }
        if file.text("network")? != self.network || file.text("finality")? != self.finality {
            return Err(file.invalid("belongs to another window"));
        }
        Ok(Some(record))
    }

    /// Whether a block's table is the one its record names.
    pub fn check_table(&self, record: &BlockRecord) -> Result<(), CaseError> {
        let [csv, _] = self.block_paths(record.link.number);
        let table = fs::read(self.case.join(&csv)).map_err(|e| match e.kind() {
            io::ErrorKind::NotFound => CaseError::Invalid {
                path: csv.clone(),
                why: "the block's table is missing".into(),
            },
            _ => CaseError::Io(e),
        })?;
        if Sha256Digest::of(&table) != record.table {
            return Err(CaseError::Mismatch {
                path: csv,
                what: "the table's SHA-256",
            });
        }
        Ok(())
    }

    /// The numbers of the blocks that have a record, sorted.
    pub fn block_numbers(&self) -> Result<Vec<u64>, CaseError> {
        let entries = match fs::read_dir(self.case.join(&self.dir).join("blocks")) {
            Ok(entries) => entries,
            Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
            Err(e) => return Err(e.into()),
        };
        let mut numbers = Vec::new();
        for entry in entries {
            let name = entry?.file_name();
            if let Some(number) = name.to_str().and_then(|n| n.strip_suffix(".json"))
                && is_decimal(number)
                && let Ok(number) = number.parse()
            {
                numbers.push(number);
            }
        }
        numbers.sort_unstable();
        Ok(numbers)
    }

    /// Writes `window.json`, replacing the last one.
    pub fn write_summary(&self, window: &WindowRecord) -> Result<String, CaseError> {
        let path = format!("{}/window.json", self.dir);
        fs::create_dir_all(self.case.join(&self.dir))?;
        self.write(&path, pretty(&self.window_json(window)).as_bytes())?;
        Ok(path)
    }

    fn block_paths(&self, number: u64) -> [String; 2] {
        ["csv", "json"].map(|ext| format!("{}/blocks/{number}.{ext}", self.dir))
    }

    /// Writes through a temporary file and a rename, so a reader never sees half a file.
    fn write(&self, path: &str, bytes: &[u8]) -> io::Result<()> {
        let path = self.case.join(path);
        let part = path.with_extension("part");
        fs::write(&part, bytes)?;
        fs::rename(&part, &path)
    }

    fn header(&self) -> BTreeMap<String, Json> {
        BTreeMap::from([
            ("version".into(), count(WINDOW_VERSION)),
            ("chain".into(), string(self.chain.as_str())),
            ("network".into(), string(&self.network)),
            ("finality".into(), string(&self.finality)),
        ])
    }

    fn block_json(&self, block: &BlockRecord) -> Json {
        let undecoded = block.undecoded.iter().map(|tx| {
            Json::Object(BTreeMap::from([
                ("signature".into(), string(&tx.id.0)),
                ("why".into(), string(&tx.why)),
            ]))
        });
        let mut fields = self.header();
        fields.extend(link_fields(&block.link));
        fields.extend([
            ("transactions".into(), count(block.transactions)),
            ("failed".into(), count(block.failed)),
            ("transfers".into(), count(block.transfers)),
            ("undecoded".into(), Json::Array(undecoded.collect())),
            ("unstated".into(), count(block.unstated)),
            ("decoder".into(), string(&block.decoder)),
            ("table".into(), digest(&block.table)),
            ("read".into(), digest(&block.read)),
            ("fetchedAt".into(), string(&block.fetched_at)),
        ]);
        Json::Object(fields)
    }

    fn window_json(&self, window: &WindowRecord) -> Json {
        let bound = |bound: &Bound| {
            let receipts = bound.receipts.iter().map(digest).collect();
            Json::Object(BTreeMap::from([
                ("slot".into(), slot(bound.number)),
                ("time".into(), time(bound.time)),
                ("receipts".into(), Json::Array(receipts)),
            ]))
        };
        let runs = window.settled.runs.iter().map(|run| {
            Json::Object(BTreeMap::from([
                ("from".into(), slot(run.from)),
                ("to".into(), slot(run.to)),
                ("fromTime".into(), time(run.time.map(|t| t.0))),
                ("toTime".into(), time(run.time.map(|t| t.1))),
            ]))
        });
        let gaps = window.settled.gaps.iter().map(|gap| {
            Json::Object(BTreeMap::from([
                ("from".into(), slot(gap.from)),
                ("to".into(), slot(gap.to)),
                ("why".into(), string(&gap.why)),
            ]))
        });
        let closing = match &window.closing {
            None => Json::Null,
            Some((link, receipt)) => {
                let mut fields = link_fields(link);
                fields.insert("receipt".into(), digest(receipt));
                Json::Object(fields)
            }
        };
        let slots = Json::Object(BTreeMap::from([
            ("asked".into(), count(window.slots())),
            ("read".into(), count(window.settled.read)),
            ("skipped".into(), count(window.settled.skipped)),
            ("notRead".into(), count(window.not_read())),
        ]));
        let mut fields = self.header();
        fields.extend([
            ("from".into(), bound(&window.from)),
            ("to".into(), bound(&window.to)),
            ("closedBy".into(), closing),
            ("slots".into(), slots),
            ("settled".into(), Json::Array(runs.collect())),
            ("gaps".into(), Json::Array(gaps.collect())),
            ("transactions".into(), count(window.transactions)),
            ("failed".into(), count(window.failed)),
            ("transfers".into(), count(window.transfers)),
            ("undecoded".into(), count(window.undecoded)),
            ("unstated".into(), count(window.unstated)),
        ]);
        Json::Object(fields)
    }
}

fn string(text: &str) -> Json {
    Json::String(text.into())
}

fn count(n: u64) -> Json {
    Json::Number(n.to_string())
}

/// A slot is a decimal string, as an anchor's number is (ADR-042).
fn slot(n: u64) -> Json {
    Json::String(n.to_string())
}

fn digest(digest: &Sha256Digest) -> Json {
    Json::String(format!("sha256:{}", digest.to_hex()))
}

fn time(time: Option<i64>) -> Json {
    time.and_then(rfc3339).map_or(Json::Null, Json::String)
}

fn link_fields(link: &Link) -> BTreeMap<String, Json> {
    let parent = BTreeMap::from([
        ("slot".into(), slot(link.parent_number)),
        ("hash".into(), string(&link.parent_hash)),
    ]);
    BTreeMap::from([
        ("slot".into(), slot(link.number)),
        ("hash".into(), string(&link.hash)),
        ("parent".into(), Json::Object(parent)),
        ("time".into(), time(link.time)),
    ])
}

/// A window file's fields, read strictly: a missing or odd field is an error that names it.
struct File {
    path: String,
    fields: BTreeMap<String, Json>,
}

impl File {
    fn read(case: &CaseFolder, path: &str) -> Result<Self, CaseError> {
        let Json::Object(fields) = parse(&fs::read(case.root.join(path))?)? else {
            return Err(CaseError::Invalid {
                path: path.into(),
                why: "isn't a JSON object".into(),
            });
        };
        let file = Self {
            path: path.into(),
            fields,
        };
        if file.fields.get("version") != Some(&count(WINDOW_VERSION)) {
            return Err(file.invalid("isn't window version 1"));
        }
        Ok(file)
    }

    fn invalid(&self, why: &str) -> CaseError {
        CaseError::Invalid {
            path: self.path.clone(),
            why: why.into(),
        }
    }

    /// The object or value inside the file, with errors that name this file.
    fn inside(&self, value: &Json, name: &str) -> Result<Self, CaseError> {
        match value {
            Json::Object(fields) => Ok(Self {
                path: self.path.clone(),
                fields: fields.clone(),
            }),
            _ => Err(self.invalid(&format!("`{name}` isn't an object"))),
        }
    }

    fn get(&self, name: &str) -> Result<&Json, CaseError> {
        self.fields
            .get(name)
            .ok_or_else(|| self.invalid(&format!("has no `{name}`")))
    }

    fn object(&self, name: &str) -> Result<Self, CaseError> {
        self.inside(self.get(name)?, name)
    }

    fn list(&self, name: &str) -> Result<&[Json], CaseError> {
        match self.get(name)? {
            Json::Array(items) => Ok(items),
            _ => Err(self.invalid(&format!("`{name}` isn't a list"))),
        }
    }

    fn text(&self, name: &str) -> Result<String, CaseError> {
        match self.get(name)? {
            Json::String(text) => Ok(text.clone()),
            _ => Err(self.invalid(&format!("`{name}` isn't a string"))),
        }
    }

    fn count(&self, name: &str) -> Result<u64, CaseError> {
        match self.get(name)? {
            Json::Number(n) => n.parse().ok(),
            _ => None,
        }
        .ok_or_else(|| self.invalid(&format!("`{name}` isn't a count")))
    }

    fn slot(&self, name: &str) -> Result<u64, CaseError> {
        Some(self.text(name)?)
            .filter(|text| is_decimal(text))
            .and_then(|text| text.parse().ok())
            .ok_or_else(|| self.invalid(&format!("`{name}` isn't a slot")))
    }

    fn time(&self, name: &str) -> Result<Option<i64>, CaseError> {
        match self.get(name)? {
            Json::Null => Ok(None),
            Json::String(text) => unix_seconds(text)
                .map(Some)
                .ok_or_else(|| self.invalid(&format!("`{name}` isn't a time in UTC"))),
            _ => Err(self.invalid(&format!("`{name}` isn't a time or null"))),
        }
    }

    fn digest(&self, name: &str) -> Result<Sha256Digest, CaseError> {
        self.digest_in(self.get(name)?, name)
    }

    fn digest_in(&self, value: &Json, name: &str) -> Result<Sha256Digest, CaseError> {
        match value {
            Json::String(text) => text
                .strip_prefix("sha256:")
                .and_then(Sha256Digest::from_hex),
            _ => None,
        }
        .ok_or_else(|| self.invalid(&format!("`{name}` isn't a sha256: digest")))
    }

    fn chain(&self) -> Result<ChainKind, CaseError> {
        match self.text("chain")?.as_str() {
            "solana" => Ok(ChainKind::Solana),
            "evm" => Ok(ChainKind::Evm),
            _ => Err(self.invalid("names an unknown chain")),
        }
    }

    fn link(&self) -> Result<Link, CaseError> {
        let parent = self.object("parent")?;
        Ok(Link {
            number: self.slot("slot")?,
            hash: self.text("hash")?,
            parent_number: parent.slot("slot")?,
            parent_hash: parent.text("hash")?,
            time: self.time("time")?,
        })
    }
}

fn block_from(file: &File) -> Result<BlockRecord, CaseError> {
    let undecoded = file
        .list("undecoded")?
        .iter()
        .map(|item| {
            let item = file.inside(item, "undecoded")?;
            Ok(Undecoded {
                id: TxId(item.text("signature")?),
                why: item.text("why")?,
            })
        })
        .collect::<Result<_, CaseError>>()?;
    Ok(BlockRecord {
        link: file.link()?,
        transactions: file.count("transactions")?,
        failed: file.count("failed")?,
        transfers: file.count("transfers")?,
        undecoded,
        unstated: file.count("unstated")?,
        decoder: file.text("decoder")?,
        table: file.digest("table")?,
        read: file.digest("read")?,
        fetched_at: file.text("fetchedAt")?,
    })
}

fn window_from(file: &File) -> Result<WindowRecord, CaseError> {
    let bound = |name: &str| {
        let bound = file.object(name)?;
        Ok::<_, CaseError>(Bound {
            number: bound.slot("slot")?,
            time: bound.time("time")?,
            receipts: bound
                .list("receipts")?
                .iter()
                .map(|value| bound.digest_in(value, "receipts"))
                .collect::<Result<_, _>>()?,
        })
    };
    let (from, to) = (bound("from")?, bound("to")?);
    if to.number < from.number {
        return Err(file.invalid("ends before it starts"));
    }
    let closing = match file.get("closedBy")? {
        Json::Null => None,
        value => {
            let closing = file.inside(value, "closedBy")?;
            Some((closing.link()?, closing.digest("receipt")?))
        }
    };
    let slots = file.object("slots")?;
    let runs = file.list("settled")?.iter().map(|value| {
        let run = file.inside(value, "settled")?;
        Ok(Run {
            from: run.slot("from")?,
            to: run.slot("to")?,
            time: run.time("fromTime")?.zip(run.time("toTime")?),
        })
    });
    let gaps = file.list("gaps")?.iter().map(|value| {
        let gap = file.inside(value, "gaps")?;
        Ok(Gap {
            from: gap.slot("from")?,
            to: gap.slot("to")?,
            why: gap.text("why")?,
        })
    });
    Ok(WindowRecord {
        from,
        to,
        closing,
        settled: Settled {
            read: slots.count("read")?,
            skipped: slots.count("skipped")?,
            runs: runs.collect::<Result<_, CaseError>>()?,
            gaps: gaps.collect::<Result<_, CaseError>>()?,
            parents_missing: Vec::new(),
        },
        transactions: file.count("transactions")?,
        failed: file.count("failed")?,
        transfers: file.count("transfers")?,
        undecoded: file.count("undecoded")?,
        unstated: file.count("unstated")?,
    })
}

/// Unix seconds from RFC 3339 to the second, in UTC (`Z`) or with an offset (`+01:00`). `None`
/// for anything else, a date that doesn't exist included.
pub fn unix_seconds(text: &str) -> Option<i64> {
    let bytes = text.as_bytes();
    let number = |from: usize, to: usize| {
        let digits = bytes.get(from..to)?;
        digits.iter().all(u8::is_ascii_digit).then(|| {
            digits
                .iter()
                .fold(0i64, |n, digit| n * 10 + i64::from(digit - b'0'))
        })
    };
    let is = |at: usize, wanted: u8| bytes.get(at) == Some(&wanted);
    if !(is(4, b'-') && is(7, b'-') && is(10, b'T') && is(13, b':') && is(16, b':')) {
        return None;
    }
    let (year, month, day) = (number(0, 4)?, number(5, 7)?, number(8, 10)?);
    let (hour, minute, second) = (number(11, 13)?, number(14, 16)?, number(17, 19)?);
    let offset = match bytes.get(19)? {
        b'Z' if bytes.len() == 20 => 0,
        sign @ (b'+' | b'-') if bytes.len() == 25 && is(22, b':') => {
            let (hours, minutes) = (number(20, 22)?, number(23, 25)?);
            if hours > 23 || minutes > 59 {
                return None;
            }
            (hours * 3600 + minutes * 60) * if *sign == b'-' { -1 } else { 1 }
        }
        _ => return None,
    };
    if !(1..=12).contains(&month) || !(1..=31).contains(&day) {
        return None;
    }
    if hour > 23 || minute > 59 || second > 59 {
        return None;
    }
    // Days from 1970-01-01, by eras of 400 years, counting the year from March.
    let y = year - i64::from(month <= 2);
    let (era, yoe) = (y.div_euclid(400), y.rem_euclid(400));
    let doy = (153 * (month + if month > 2 { -3 } else { 9 }) + 2) / 5 + day - 1;
    let days = era * 146_097 + yoe * 365 + yoe / 4 - yoe / 100 + doy - 719_468;
    let seconds = days * 86_400 + hour * 3600 + minute * 60 + second;
    // A day the month doesn't have comes back as another date.
    let written = rfc3339(seconds)?;
    (written.as_bytes()[..10] == bytes[..10]).then_some(seconds - offset)
}
