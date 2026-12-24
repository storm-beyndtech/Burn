//! `burn-mcp`: see `burn-mcp --help`. Only protocol messages go to stdout.

use std::io::{self, BufRead, Read, Write};
use std::process::ExitCode;

use burn_cli::default_cache_dir;
use burn_cli::http::HttpTransport;
use burn_mcp::args::{self, Command, HELP, RPC_VARIABLE, ServeArgs};
use burn_mcp::protocol::{MAX_MESSAGE, answer, too_long};
use burn_mcp::{Config, Server};

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let result = match args::parse(&args, std::env::var(RPC_VARIABLE).ok()) {
        Ok(Command::Help) => {
            print!("{HELP}");
            Ok(())
        }
        Ok(Command::Version) => {
            println!("burn-mcp {}", env!("CARGO_PKG_VERSION"));
            Ok(())
        }
        Ok(Command::Serve(args)) => serve(args),
        Err(why) => Err(why),
    };
    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(why) => {
            eprintln!("burn-mcp: {why}");
            ExitCode::FAILURE
        }
    }
}

fn serve(args: ServeArgs) -> Result<(), String> {
    let case = args
        .case
        .canonicalize()
        .ok()
        .filter(|path| path.is_dir())
        .ok_or("--case isn't a folder that exists")?;
    let transport = args.rpc.as_deref().map(HttpTransport::new).transpose()?;
    let mut config = Config::new(case);
    config.network = args.network;
    config.finality = args.finality;
    config.limits = args.limits;
    config.capabilities = args.capabilities;
    config.cache = default_cache_dir().filter(|_| !args.no_cache);
    let runtime = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .map_err(|e| format!("couldn't start: {e}"))?;
    let mut server = Server::new(config, transport);
    server
        .log()
        .check()
        .map_err(|e| format!("agent-runs.jsonl can't be written in the case: {e}"))?;
    let mut input = io::stdin().lock();
    let mut output = io::stdout().lock();
    loop {
        let reply = match read_line(&mut input).map_err(|e| format!("reading: {e}"))? {
            Line::End => return Ok(()),
            Line::TooLong => Some(too_long()),
            Line::Message(line) if line.iter().all(u8::is_ascii_whitespace) => None,
            Line::Message(line) => runtime.block_on(answer(&mut server, &line)),
        };
        if let Some(reply) = reply
            && writeln!(output, "{reply}")
                .and_then(|()| output.flush())
                .is_err()
        {
            // The client is gone.
            return Ok(());
        }
    }
}

enum Line {
    Message(Vec<u8>),
    TooLong,
    End,
}

/// Reads one line, holding no more than [`MAX_MESSAGE`] bytes of it.
fn read_line(input: &mut impl BufRead) -> io::Result<Line> {
    let mut line = Vec::new();
    let limit = MAX_MESSAGE as u64 + 1;
    if input.by_ref().take(limit).read_until(b'\n', &mut line)? == 0 {
        return Ok(Line::End);
    }
    if line.last() == Some(&b'\n') || line.len() <= MAX_MESSAGE {
        return Ok(Line::Message(line));
    }
    // Skip the rest of it.
    loop {
        let buffer = input.fill_buf()?;
        if buffer.is_empty() {
            return Ok(Line::TooLong);
        }
        let (used, done) = match buffer.iter().position(|b| *b == b'\n') {
            Some(at) => (at + 1, true),
            None => (buffer.len(), false),
        };
        input.consume(used);
        if done {
            return Ok(Line::TooLong);
        }
    }
}
