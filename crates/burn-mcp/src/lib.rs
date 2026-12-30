//! Burn's core as an MCP server over stdio (ADR-026). An agent works on one case folder with four
//! groups of tools: read the case, fetch chain data, analyse, and propose. There is no tool that
//! writes an observed record: only a chain read does that, through the core.
//!
//! Text that came from the chain or from a case file is never mixed into a sentence. It comes back
//! as `{"untrusted_text": "…"}`, and so does any address, time or signature that doesn't have the
//! shape it should (see [`value`]).

pub mod args;
pub mod budget;
pub mod clock;
pub mod links;
pub mod protocol;
pub mod runlog;
pub mod server;
pub mod tools;
pub mod value;

pub use server::{Config, Report, RunResult, Server};
