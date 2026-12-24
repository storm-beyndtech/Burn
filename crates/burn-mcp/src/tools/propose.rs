//! Proposals: what an agent concludes, left in `proposals/` for a person to accept or reject
//! (ADR-026). The tier is derived or hypothesis. There is no way to say observed.

use std::fs::{self, OpenOptions};
use std::io::{ErrorKind, Write};
use std::path::Path;

use burn_chain_solana::Transport;
use burn_core::receipt::Json;

use super::args::Args;
use super::{Outcome, ToolError};
use crate::server::Server;
use crate::value::{list, object, text};

/// The proposal file's format version.
pub const PROPOSAL_VERSION: &str = "1";
const MAX_STATEMENT: usize = 2000;
/// The most proposals one run can leave.
const MAX_PROPOSALS: usize = 999;

/// How many proposals the case holds.
pub fn saved(case: &Path) -> Result<usize, ToolError> {
    match fs::read_dir(case.join("proposals")) {
        Ok(entries) => Ok(entries
            .flatten()
            .filter(|e| e.path().extension().is_some_and(|x| x == "json"))
            .count()),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(0),
        Err(_) => Err(ToolError::Failed("The proposals can't be listed.".into())),
    }
}

pub fn finding<T: Transport>(server: &Server<T>, args: &mut Args) -> Result<Outcome, ToolError> {
    let tier = args.text("tier")?;
    if tier != "derived" && tier != "hypothesis" {
        return Err(ToolError::Invalid(
            "`tier` is derived or hypothesis. Only a chain read is observed.".into(),
        ));
    }
    let statement = args.text("statement")?;
    if statement.trim().is_empty() || statement.chars().count() > MAX_STATEMENT {
        return Err(ToolError::Invalid(format!(
            "`statement` has from 1 to {MAX_STATEMENT} characters."
        )));
    }
    let confidence = args.maybe_text("confidence")?;
    if confidence
        .as_deref()
        .is_some_and(|c| !["high", "medium", "low"].contains(&c))
    {
        return Err(ToolError::Invalid(
            "`confidence` is high, medium or low.".into(),
        ));
    }
    let subjects = args.addresses("subjects", 0)?;
    let digests = args.digests("receipts")?;
    for hex in &digests {
        // Reading it checks it: a receipt that no longer matches its files supports nothing.
        server.folder.read_receipt(hex).map_err(|_| {
            ToolError::Failed(format!(
                "The case holds no sound receipt sha256:{hex}. Fetch it first."
            ))
        })?;
    }
    let receipts: Vec<_> = digests.iter().map(|hex| format!("sha256:{hex}")).collect();
    let failed = |_| ToolError::Failed("The proposal couldn't be saved.".into());
    let dir = server.config.case.join("proposals");
    fs::create_dir_all(&dir).map_err(failed)?;
    for number in 1..=MAX_PROPOSALS {
        let id = format!(
            "PRP-{}-{number:03}",
            server.config.run.trim_start_matches("run-")
        );
        let mut file = match OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(dir.join(format!("{id}.json")))
        {
            Ok(file) => file,
            Err(e) if e.kind() == ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(failed(e)),
        };
        let proposal = object([
            ("version", Json::Number(PROPOSAL_VERSION.into())),
            ("id", text(&id)),
            ("run", text(&server.config.run)),
            ("tier", text(&tier)),
            ("statement", text(&statement)),
            ("confidence", confidence.as_deref().map_or(Json::Null, text)),
            ("subjects", list(subjects.iter().map(|s| text(s)))),
            ("receipts", list(receipts.iter().map(|r| text(r)))),
            ("createdAt", text(&(server.config.clock)())),
        ]);
        writeln!(file, "{}", proposal.to_canonical()).map_err(failed)?;
        return Ok(Outcome {
            value: object([
                ("proposal", text(&id)),
                ("tier", text(&tier)),
                (
                    "status",
                    text("waiting for a person to accept or reject it"),
                ),
            ]),
            receipts,
            produced: vec![id],
            ..Outcome::default()
        });
    }
    Err(ToolError::Refused(format!(
        "This run already left {MAX_PROPOSALS} proposals."
    )))
}
