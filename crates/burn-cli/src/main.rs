//! `burn`: see `burn --help`.

use std::io::{self, Write};
use std::process::ExitCode;

use burn_cli::args::{self, CASE_HELP, FETCH_HELP, HELP, VERIFY_HELP};
use burn_cli::http::HttpTransport;
use burn_cli::{
    Command, Topic, case_init, case_show, default_cache_dir, exit, fetch_command, verify_command,
};

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let mut out = io::stdout().lock();
    let code = match args::parse(&args) {
        Err(why) => {
            eprintln!("burn: {why}");
            exit::FAILED
        }
        Ok(command) => run(command, &mut out),
    };
    let _ = out.flush();
    ExitCode::from(u8::try_from(code).unwrap_or(1))
}

fn run(command: Command, out: &mut dyn Write) -> i32 {
    let result = match command {
        Command::Help(topic) => {
            let text = match topic {
                Topic::Burn => HELP,
                Topic::Fetch => FETCH_HELP,
                Topic::Verify => VERIFY_HELP,
                Topic::Case => CASE_HELP,
            };
            write!(out, "{text}").map(|_| exit::OK).map_err(Into::into)
        }
        Command::Version => writeln!(out, "burn {}", env!("CARGO_PKG_VERSION"))
            .map(|_| exit::OK)
            .map_err(Into::into),
        Command::CaseInit { dir } => case_init(&dir, out).map(|_| exit::OK),
        Command::CaseShow { dir } => case_show(&dir, out),
        Command::Fetch(args) => {
            let (transport, runtime) = match connect(Some(&args.rpc)) {
                Ok((Some(transport), runtime)) => (transport, runtime),
                Ok((None, _)) => unreachable!("an endpoint was given"),
                Err(why) => {
                    eprintln!("burn: {why}");
                    return exit::FAILED;
                }
            };
            runtime
                .block_on(fetch_command(transport, &args, default_cache_dir(), out))
                .map(|summary| summary.exit_code())
        }
        Command::Verify(args) => {
            // No cache is opened: verification reads the chain again (ADR-025, amended).
            let (transport, runtime) = match connect(args.rpc.as_deref()) {
                Ok(pair) => pair,
                Err(why) => {
                    eprintln!("burn: {why}");
                    return exit::FAILED;
                }
            };
            runtime.block_on(verify_command(transport, &args, out))
        }
    };
    result.unwrap_or_else(|e| {
        eprintln!("burn: {e}");
        exit::FAILED
    })
}

/// The HTTP transport for an endpoint, if one was given, and a single-threaded runtime.
fn connect(rpc: Option<&str>) -> Result<(Option<HttpTransport>, tokio::runtime::Runtime), String> {
    let transport = rpc.map(HttpTransport::new).transpose()?;
    let runtime = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .map_err(|e| format!("couldn't start: {e}"))?;
    Ok((transport, runtime))
}
