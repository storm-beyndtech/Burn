//! The tools, in the groups of ADR-026. No group writes an observed record: the chain tools save
//! what the core read, and `propose_finding` writes a proposal a person still has to accept.

mod analyse;
mod args;
mod chain;
mod propose;
mod read;
pub(crate) mod transfers;

use burn_chain_solana::Transport;
use burn_core::case::CaseError;
use burn_core::chain::AdapterError;
use burn_core::receipt::Json;

use crate::budget::Capabilities;
use crate::server::{RunResult, Server};
use crate::value::{list, object, text, untrusted};
use args::Args;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Group {
    /// Read the case folder.
    Read,
    /// Read the chain, through the core, into the case.
    Fetch,
    /// Work something out from the case. The result is derived.
    Analyse,
    /// Leave a finding for a person to review.
    Propose,
}

impl Group {
    pub const ALL: [Group; 4] = [Group::Read, Group::Fetch, Group::Analyse, Group::Propose];

    pub fn as_str(self) -> &'static str {
        match self {
            Group::Read => "read",
            Group::Fetch => "fetch",
            Group::Analyse => "analyse",
            Group::Propose => "propose",
        }
    }
}

#[derive(Debug)]
pub struct Tool {
    pub name: &'static str,
    pub group: Group,
    pub title: &'static str,
    pub description: &'static str,
    /// Each argument: its name, its JSON Schema, and whether it's required.
    arguments: &'static [Argument],
}

#[derive(Debug)]
struct Argument {
    name: &'static str,
    schema: &'static str,
    required: bool,
}

const fn needs(name: &'static str, schema: &'static str) -> Argument {
    Argument {
        name,
        schema,
        required: true,
    }
}

const fn takes(name: &'static str, schema: &'static str) -> Argument {
    Argument {
        name,
        schema,
        required: false,
    }
}

const ADDRESS: &str = r#"{"type":"string","description":"A Solana address, in base58."}"#;
const DIGEST: &str =
    r#"{"type":"string","pattern":"^sha256:[0-9a-f]{64}$","description":"A receipt's digest."}"#;
const OFFSET: &str = r#"{"type":"integer","minimum":0,"description":"How many to skip."}"#;

/// Every tool, always in this order.
pub const TOOLS: [Tool; 12] = [
    Tool {
        name: "case_overview",
        group: Group::Read,
        title: "What the case holds",
        description: "Counts the case's receipts, transfers, notes and proposals, with the time its transfers span. Start here.",
        arguments: &[],
    },
    Tool {
        name: "case_transfers",
        group: Group::Read,
        title: "The case's transfers",
        description: "Lists the case's observed transfers in time order, each with the receipt it came from. Filter by an address on either side and by time.",
        arguments: &[
            takes("address", ADDRESS),
            takes(
                "from_time",
                r#"{"type":"string","description":"The earliest time, as 2026-12-18T20:21:33Z."}"#,
            ),
            takes(
                "to_time",
                r#"{"type":"string","description":"The latest time, as 2026-12-18T20:21:33Z."}"#,
            ),
            takes(
                "limit",
                r#"{"type":"integer","minimum":1,"maximum":200,"description":"How many to list; 50 if left out."}"#,
            ),
            takes("offset", OFFSET),
        ],
    },
    Tool {
        name: "case_receipts",
        group: Group::Read,
        title: "The case's receipts",
        description: "Lists the chain reads the case holds, by digest, and whether each still matches its files.",
        arguments: &[
            takes(
                "limit",
                r#"{"type":"integer","minimum":1,"maximum":100,"description":"How many to list; 50 if left out."}"#,
            ),
            takes("offset", OFFSET),
        ],
    },
    Tool {
        name: "case_receipt",
        group: Group::Read,
        title: "One receipt",
        description: "Reads one receipt with the chain's response as it arrived. A long response comes in parts: ask again with the next offset.",
        arguments: &[
            needs("digest", DIGEST),
            takes(
                "offset",
                r#"{"type":"integer","minimum":0,"description":"How many characters of the response to skip."}"#,
            ),
        ],
    },
    Tool {
        name: "case_notes",
        group: Group::Read,
        title: "The case's notes",
        description: "Lists the case's Markdown notes: its entities, observations, claims and hypotheses.",
        arguments: &[
            takes(
                "limit",
                r#"{"type":"integer","minimum":1,"maximum":500,"description":"How many to list; 200 if left out."}"#,
            ),
            takes("offset", OFFSET),
        ],
    },
    Tool {
        name: "case_note",
        group: Group::Read,
        title: "One note",
        description: "Reads one Markdown note. A long note comes in parts: ask again with the next offset.",
        arguments: &[
            needs(
                "path",
                r#"{"type":"string","description":"The note's path, as case_notes lists it."}"#,
            ),
            takes(
                "offset",
                r#"{"type":"integer","minimum":0,"description":"How many characters to skip."}"#,
            ),
        ],
    },
    Tool {
        name: "chain_transaction",
        group: Group::Fetch,
        title: "Fetch a transaction",
        description: "Reads one Solana transaction and saves its receipt and its transfers into the case.",
        arguments: &[needs(
            "signature",
            r#"{"type":"string","description":"The transaction's signature, in base58."}"#,
        )],
    },
    Tool {
        name: "chain_history",
        group: Group::Fetch,
        title: "Fetch an address's history",
        description: "Reads the signatures of an address's transactions, newest first, and saves the receipt. It doesn't read the transactions themselves.",
        arguments: &[
            needs("address", ADDRESS),
            takes(
                "limit",
                r#"{"type":"integer","minimum":1,"maximum":1000,"description":"How many signatures; 20 if left out."}"#,
            ),
            takes(
                "before",
                r#"{"type":"string","description":"Continue after this signature."}"#,
            ),
        ],
    },
    Tool {
        name: "chain_account",
        group: Group::Fetch,
        title: "Fetch an account",
        description: "Reads an address's SOL balance and owner program now, and saves the receipt.",
        arguments: &[needs("address", ADDRESS)],
    },
    Tool {
        name: "analyse_funders",
        group: Group::Analyse,
        title: "Who paid an address",
        description: "Groups the case's transfers into an address by who sent them, earliest first. It only knows the transfers the case holds.",
        arguments: &[
            needs("address", ADDRESS),
            takes(
                "before",
                r#"{"type":"string","description":"Only transfers up to this time, as 2026-12-18T20:21:33Z."}"#,
            ),
        ],
    },
    Tool {
        name: "analyse_common_funders",
        group: Group::Analyse,
        title: "Who paid several addresses",
        description: "Finds the wallets that paid two or more of the addresses given. A shared funder can be an exchange or another service: it doesn't show common ownership.",
        arguments: &[needs(
            "addresses",
            r#"{"type":"array","items":{"type":"string"},"minItems":2,"maxItems":50,"uniqueItems":true,"description":"Solana addresses, in base58."}"#,
        )],
    },
    Tool {
        name: "propose_finding",
        group: Group::Propose,
        title: "Propose a finding",
        description: "Leaves a finding for a person to accept or reject. It's derived (it follows from the receipts) or a hypothesis. It can't be observed: only a chain read is.",
        arguments: &[
            needs(
                "tier",
                r#"{"type":"string","enum":["derived","hypothesis"]}"#,
            ),
            needs(
                "statement",
                r#"{"type":"string","minLength":1,"maxLength":2000,"description":"What you found, and what would weaken it."}"#,
            ),
            needs(
                "receipts",
                r#"{"type":"array","items":{"type":"string","pattern":"^sha256:[0-9a-f]{64}$"},"minItems":1,"maxItems":50,"uniqueItems":true,"description":"The receipts it rests on. The case must hold them."}"#,
            ),
            takes(
                "subjects",
                r#"{"type":"array","items":{"type":"string"},"maxItems":50,"uniqueItems":true,"description":"The addresses it's about, in base58."}"#,
            ),
            needs(
                "confidence",
                r#"{"type":"number","minimum":0,"maximum":1,"description":"How sure you are, with up to four decimals."}"#,
            ),
        ],
    },
];

pub fn find(name: &str) -> Option<&'static Tool> {
    static ALL: [Tool; 12] = TOOLS;
    ALL.iter().find(|tool| tool.name == name)
}

/// The tools a run has, as `tools/list` gives them.
pub fn definitions(capabilities: &Capabilities) -> Json {
    let on = TOOLS.iter().filter(|tool| capabilities.allows(tool.group));
    list(on.map(|tool| {
        let properties = tool
            .arguments
            .iter()
            .map(|a| (a.name.to_string(), schema(a.schema)))
            .collect();
        let required = list(
            tool.arguments
                .iter()
                .filter(|a| a.required)
                .map(|a| text(a.name)),
        );
        let reads = matches!(tool.group, Group::Read | Group::Analyse);
        object([
            ("name", text(tool.name)),
            ("title", text(tool.title)),
            ("description", text(tool.description)),
            (
                "inputSchema",
                object([
                    ("type", text("object")),
                    ("properties", Json::Object(properties)),
                    ("required", required),
                    ("additionalProperties", Json::Bool(false)),
                ]),
            ),
            (
                "annotations",
                object([
                    ("readOnlyHint", Json::Bool(reads)),
                    ("destructiveHint", Json::Bool(false)),
                    ("openWorldHint", Json::Bool(tool.group == Group::Fetch)),
                ]),
            ),
        ])
    }))
}

fn schema(json: &str) -> Json {
    burn_core::receipt::parse(json.as_bytes()).unwrap_or(Json::Null)
}

/// What a tool that answered did.
#[derive(Debug)]
pub struct Outcome {
    pub value: Json,
    pub receipts: Vec<String>,
    pub produced: Vec<String>,
    /// Whether it went through the chain adapter.
    pub read_chain: bool,
}

impl Default for Outcome {
    fn default() -> Self {
        Self {
            value: Json::Null,
            receipts: Vec::new(),
            produced: Vec::new(),
            read_chain: false,
        }
    }
}

/// Why a tool didn't answer. Each reason is the server's own words; anything another party wrote
/// is kept apart, in the detail.
#[derive(Debug)]
pub enum ToolError {
    /// The arguments aren't right.
    Invalid(String),
    Failed(String),
    /// The chain, or the endpoint, gave an error of its own.
    Chain {
        reason: String,
        detail: String,
    },
    Refused(String),
    Timeout(String),
}

impl ToolError {
    pub fn chain(reason: &str, detail: String) -> Self {
        ToolError::Chain {
            reason: reason.into(),
            detail,
        }
    }

    pub fn reason(&self) -> &str {
        match self {
            ToolError::Invalid(why)
            | ToolError::Failed(why)
            | ToolError::Refused(why)
            | ToolError::Timeout(why)
            | ToolError::Chain { reason: why, .. } => why,
        }
    }

    pub fn result(&self) -> RunResult {
        match self {
            ToolError::Refused(_) => RunResult::Refused,
            ToolError::Timeout(_) => RunResult::Timeout,
            _ => RunResult::Error,
        }
    }

    pub fn to_json(&self) -> Json {
        let kind = match self {
            ToolError::Invalid(_) => "invalid_arguments",
            ToolError::Failed(_) => "failed",
            ToolError::Chain { .. } => "chain",
            ToolError::Refused(_) => "refused",
            ToolError::Timeout(_) => "timeout",
        };
        let detail = match self {
            ToolError::Chain { detail, .. } => untrusted(detail),
            _ => Json::Null,
        };
        object([(
            "error",
            object([
                ("kind", text(kind)),
                ("reason", text(self.reason())),
                ("detail", detail),
            ]),
        )])
    }
}

impl From<AdapterError> for ToolError {
    fn from(error: AdapterError) -> Self {
        let reason = match &error {
            AdapterError::Unavailable(_) => {
                "The endpoint couldn't give this now. That's a gap, not proof it doesn't exist."
            }
            AdapterError::Unsupported(_) => "The endpoint can't answer this.",
            AdapterError::InvalidResponse(_) | AdapterError::Canonical(_) => {
                "The endpoint's answer isn't what the method promises, so it wasn't saved."
            }
            AdapterError::Transport(_) => "The endpoint didn't answer.",
        };
        ToolError::chain(reason, error.to_string())
    }
}

impl From<CaseError> for ToolError {
    fn from(error: CaseError) -> Self {
        ToolError::chain(
            "A file in the case couldn't be read or written.",
            error.to_string(),
        )
    }
}

pub async fn run<T: Transport>(
    server: &mut Server<T>,
    tool: &Tool,
    arguments: Json,
) -> Result<Outcome, ToolError> {
    let names = tool.arguments.iter().map(|a| a.name);
    let mut args = Args::new(arguments, names)?;
    match tool.name {
        "case_overview" => read::overview(server),
        "case_transfers" => read::transfers(server, &mut args),
        "case_receipts" => read::receipts(server, &mut args),
        "case_receipt" => read::receipt(server, &mut args),
        "case_notes" => read::notes(server, &mut args),
        "case_note" => read::note(server, &mut args),
        "chain_transaction" => chain::transaction(server, &mut args).await,
        "chain_history" => chain::history(server, &mut args).await,
        "chain_account" => chain::account(server, &mut args).await,
        "analyse_funders" => analyse::funders(server, &mut args),
        "analyse_common_funders" => analyse::common_funders(server, &mut args),
        "propose_finding" => propose::finding(server, &mut args),
        _ => Err(ToolError::Failed("The tool has no code behind it.".into())),
    }
}
