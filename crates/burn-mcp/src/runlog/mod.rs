//! BW-10-05: every tool call as a line of the case's `agent-runs.jsonl` (ADR-021, ADR-026). The
//! file is only ever added to.

use std::collections::BTreeMap;
use std::fs::{File, OpenOptions};
use std::io::{self, Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};

use burn_core::receipt::Json;

use crate::server::Report;
use crate::value::{count, list, object, text};

pub const FILE: &str = "agent-runs.jsonl";
/// The most characters of a request or an answer kept in a line. The receipts hold the rest.
pub const KEPT: usize = 8_000;

#[derive(Debug)]
pub struct RunLog {
    path: PathBuf,
    run: String,
    written: usize,
}

impl RunLog {
    pub fn new(case: &Path, run: &str) -> Self {
        Self {
            path: case.join(FILE),
            run: run.into(),
            written: 0,
        }
    }

    /// Opens the log without writing, so a case that can't keep one is found before any call.
    pub fn check(&self) -> io::Result<()> {
        self.open().map(drop)
    }

    fn open(&self) -> io::Result<File> {
        OpenOptions::new()
            .read(true)
            .append(true)
            .create(true)
            .open(&self.path)
    }

    pub fn append(&mut self, report: &Report) -> io::Result<()> {
        let mut file = self.open()?;
        let number = self.written + 1;
        let id = format!("call-{}-{number:04}", self.run.trim_start_matches("run-"));
        let mut line = String::new();
        // A line cut short by a crash stays its own broken line and doesn't spoil this one.
        if file.seek(SeekFrom::End(0))? > 0 {
            file.seek(SeekFrom::End(-1))?;
            let mut last = [0];
            file.read_exact(&mut last)?;
            if last != *b"\n" {
                line.push('\n');
            }
        }
        line.push_str(&entry(&id, &self.run, report).to_canonical());
        line.push('\n');
        // One write, so two servers on one case don't mix their lines.
        file.write_all(line.as_bytes())?;
        self.written = number;
        Ok(())
    }
}

fn entry(id: &str, run: &str, report: &Report) -> Json {
    let mut fields = BTreeMap::from(
        [
            ("id", text(id)),
            ("run", text(run)),
            ("tool", text(report.tool)),
            ("start", text(&report.start)),
            ("end", text(&report.end)),
            (
                "cost",
                object([
                    ("credits", Json::Number(report.credits.to_string())),
                    // The provider's price in dollars isn't known, and that isn't 0.
                    ("usd", Json::Null),
                ]),
            ),
            ("result", text(report.result.as_str())),
            ("receipts", list(report.receipts.iter().map(|r| text(r)))),
            ("producedIds", list(report.produced.iter().map(|p| text(p)))),
            ("request", Json::String(kept(&report.arguments))),
            ("response", Json::String(kept(&report.value))),
        ]
        .map(|(key, value)| (key.to_string(), value)),
    );
    if let Some(reason) = &report.reason {
        fields.insert("reason".into(), text(reason));
    }
    Json::Object(fields)
}

/// The JSON as text. One that's too long keeps its start and says how long it was.
fn kept(value: &Json) -> String {
    let whole = value.to_canonical();
    let length = whole.chars().count();
    if length <= KEPT {
        return whole;
    }
    object([
        ("cut_from_characters", count(length)),
        ("starts", Json::String(whole.chars().take(KEPT).collect())),
    ])
    .to_canonical()
}
