//! `burn-mcp`'s arguments.

use std::path::PathBuf;

use crate::budget::{Capabilities, Limits};
use crate::tools::Group;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Command {
    Help,
    Version,
    Serve(ServeArgs),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ServeArgs {
    pub case: PathBuf,
    /// The user's JSON-RPC endpoint. It may hold a key: it's never printed or written.
    pub rpc: Option<String>,
    pub network: Option<String>,
    pub finality: String,
    pub no_cache: bool,
    pub limits: Limits,
    pub capabilities: Capabilities,
}

pub const RPC_VARIABLE: &str = "BURN_RPC_URL";

pub const HELP: &str = "\
burn-mcp: Burn's core as an MCP server over stdio

Usage: burn-mcp --case <folder> [options]

An agent's client starts it and talks to it over stdin and stdout.

  --case <folder>     The case folder the agent works on. It must exist.
  --rpc <url>         Your Solana JSON-RPC endpoint. Without one, the agent can't fetch.
                      Set BURN_RPC_URL instead when the URL holds a key.
  --network <name>    The cluster, checked against the endpoint. Needed for a private one.
  --finality <level>  finalized (the default) or confirmed.
  --no-cache          Read the chain again instead of using the receipt cache.

What one run (one start of the server) may do:

  --max-requests <n>  Requests to the endpoint; 200 if left out.
  --max-credits <n>   Your provider's credits; no limit if left out.
  --credits-per-request <n>
                      What your provider charges for a request; 1 if left out.
  --without <group>   Switch off read, fetch, analyse or propose. Repeat for more.

  -h, --help          This text.
  -V, --version       The version.
";

pub fn parse(args: &[String], rpc_variable: Option<String>) -> Result<Command, String> {
    let mut case = None;
    let mut serve = ServeArgs {
        case: PathBuf::new(),
        rpc: rpc_variable.filter(|url| !url.is_empty()),
        network: None,
        finality: "finalized".into(),
        no_cache: false,
        limits: Limits::default(),
        capabilities: Capabilities::default(),
    };
    let mut rest = args.iter();
    while let Some(arg) = rest.next() {
        let mut value = || {
            rest.next()
                .cloned()
                .ok_or_else(|| format!("{arg} needs a value"))
        };
        match arg.as_str() {
            "-h" | "--help" => return Ok(Command::Help),
            "-V" | "--version" => return Ok(Command::Version),
            "--case" => case = Some(PathBuf::from(value()?)),
            "--rpc" => serve.rpc = Some(value()?),
            "--network" => serve.network = Some(value()?),
            "--finality" => {
                serve.finality = value()?;
                if !["finalized", "confirmed"].contains(&serve.finality.as_str()) {
                    return Err("--finality is finalized or confirmed".into());
                }
            }
            "--no-cache" => serve.no_cache = true,
            "--max-requests" => serve.limits.requests = whole(arg, &value()?)?,
            "--max-credits" => serve.limits.credits = Some(whole(arg, &value()?)?),
            "--credits-per-request" => {
                serve.limits.credits_per_request = whole(arg, &value()?)?;
            }
            "--without" => {
                let name = value()?;
                let group = Group::ALL.into_iter().find(|g| g.as_str() == name);
                serve
                    .capabilities
                    .switch_off(group.ok_or("--without is read, fetch, analyse or propose")?);
            }
            // Not echoed: a mistyped argument could be the endpoint with its key.
            _ => return Err("an argument isn't one burn-mcp knows; see burn-mcp --help".into()),
        }
    }
    serve.case = case.ok_or("--case <folder> is needed")?;
    Ok(Command::Serve(serve))
}

fn whole(name: &str, value: &str) -> Result<u64, String> {
    value
        .parse()
        .map_err(|_| format!("{name} is a whole number"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn read(args: &[&str], variable: Option<&str>) -> Result<Command, String> {
        let args: Vec<String> = args.iter().map(|a| a.to_string()).collect();
        parse(&args, variable.map(Into::into))
    }

    #[test]
    fn reads_the_case_and_the_endpoint() {
        let Ok(Command::Serve(args)) = read(&["--case", "a case"], Some("https://a.test")) else {
            panic!("should serve");
        };
        assert_eq!(args.case, PathBuf::from("a case"));
        assert_eq!(args.rpc.as_deref(), Some("https://a.test"));
        assert_eq!(args.finality, "finalized");
        let Ok(Command::Serve(args)) = read(
            &["--case", "c", "--rpc", "https://b.test"],
            Some("https://a.test"),
        ) else {
            panic!("should serve");
        };
        assert_eq!(args.rpc.as_deref(), Some("https://b.test"));
    }

    #[test]
    fn reads_what_a_run_may_do() {
        let Ok(Command::Serve(args)) = read(
            &[
                "--case",
                "c",
                "--max-requests",
                "5",
                "--max-credits",
                "100",
                "--credits-per-request",
                "10",
                "--without",
                "fetch",
            ],
            None,
        ) else {
            panic!("should serve");
        };
        assert_eq!(
            args.limits,
            Limits {
                requests: 5,
                credits: Some(100),
                credits_per_request: 10
            }
        );
        assert!(!args.capabilities.allows(Group::Fetch));
        assert!(args.capabilities.allows(Group::Propose));
        for wrong in [
            ["--max-requests", "-1"],
            ["--max-credits", "a lot"],
            ["--without", "write"],
        ] {
            assert!(read(&["--case", "c", wrong[0], wrong[1]], None).is_err());
        }
    }

    #[test]
    fn says_whats_wrong_without_repeating_a_key() {
        assert!(read(&[], None).unwrap_err().contains("--case"));
        assert!(
            read(&["--case"], None)
                .unwrap_err()
                .contains("needs a value")
        );
        assert!(read(&["--case", "c", "--finality", "processed"], None).is_err());
        let error = read(&["--case", "c", "https://a.test/?api-key=SECRET"], None).unwrap_err();
        assert!(!error.contains("SECRET"));
    }
}
