//! A server on a scratch copy of the core's test case, reading recorded mainnet responses. No test
//! touches the network.
#![allow(dead_code)]

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

use burn_chain_solana::{Recorded, Transport};
use burn_core::receipt::{Json, parse};
use burn_mcp::protocol::{MODERN, answer};
use burn_mcp::{Config, Server};

pub const SOL_TRANSFER: &str =
    "5Hfwije2fm1TtUPM3YJ2nokwYEXJFeSz1AjNAB2QSsxt9McjpcAUuCNQ8fPbGJHjxWiDnh7Kn6H3GUjsa9rbH9cv";
pub const FAILED: &str =
    "64fR2kDVBhcvpq7vPx91Abs6hFkNH4dw1wfNjJDnoVPZzg4skovEXgBKWhLtF5L51e2hiiutSZzKvcd4vHAyinWY";
pub const PING: &str = "ping6gwBZx1ccMMFyLgkVSupUmujYrFidEXuNRPq989";
/// Two wallets of the core's test case: the first pays the second.
pub const PAYER: &str = "AgmLJBMDCqWynYnQiPCuj9ewsNNsBJXyzoUhD9LJzN51";
pub const PAID: &str = "3u4udZEjmFsKneB288QwsShsjXnVrTSZLPzUK9umJZLK";
pub const RECEIPT: &str = "sha256:e8252d19d4986b19d7bdba82571618e29c22e3271853666ffd03f32e67648130";

fn crates() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..")
}

/// Every recording the workspace has: the adapter's and the command line's.
pub fn recorded() -> Recorded {
    let mut all = Recorded::from_dir(crates().join("burn-chain-solana/tests/recordings")).unwrap();
    let own = crates().join("burn-cli/tests/recordings");
    for entry in fs::read_dir(&own).unwrap() {
        let path = entry.unwrap().path();
        let name = path.file_name().unwrap().to_str().unwrap().to_string();
        if let Some(stem) = name.strip_suffix(".request.json") {
            let response = fs::read(own.join(format!("{stem}.response.json"))).unwrap();
            all = all.with(&fs::read(&path).unwrap(), &response).unwrap();
        }
    }
    all
}

/// An empty folder of this test's own.
pub fn scratch(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("burn-mcp-{}-{name}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    dir
}

/// A scratch copy of the core's test case, with one note.
pub fn case(name: &str) -> PathBuf {
    let dir = scratch(name);
    for sub in ["receipts", "transfers"] {
        fs::create_dir_all(dir.join(sub)).unwrap();
        for entry in fs::read_dir(crates().join("burn-core/tests/case-folder").join(sub)).unwrap() {
            let entry = entry.unwrap();
            fs::copy(entry.path(), dir.join(sub).join(entry.file_name())).unwrap();
        }
    }
    fs::create_dir_all(dir.join("notes")).unwrap();
    fs::write(dir.join("notes/lead.md"), "# Lead\n\nA note.\n").unwrap();
    dir
}

pub fn config(case: &Path) -> Config {
    let mut config = Config::new(case);
    config.run = "run-test".into();
    config
}

pub fn server(case: &Path) -> Server<Recorded> {
    Server::new(config(case), Some(recorded()))
}

pub fn wait<F: Future>(future: F) -> F::Output {
    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .unwrap()
        .block_on(future)
}

/// Sends one message and reads the answer.
pub fn send<T: Transport>(server: &mut Server<T>, message: &str) -> Option<Json> {
    let answer = wait(answer(server, message.as_bytes()))?;
    assert!(!answer.contains('\n'), "a message is one line");
    Some(parse(answer.as_bytes()).unwrap())
}

pub fn meta() -> String {
    format!(
        r#""_meta":{{"io.modelcontextprotocol/protocolVersion":"{MODERN}","io.modelcontextprotocol/clientCapabilities":{{}}}}"#
    )
}

/// Calls a tool and gives whether it answered, with its structured content.
pub fn call<T: Transport>(server: &mut Server<T>, tool: &str, arguments: &str) -> (bool, Json) {
    let message = format!(
        r#"{{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{{"name":"{tool}","arguments":{arguments},{}}}}}"#,
        meta()
    );
    let answer = send(server, &message).unwrap();
    let result = at(&answer, &["result"]).clone();
    let value = at(&result, &["structuredContent"]).clone();
    // The text block says the same thing and nothing else.
    let Json::Array(content) = at(&result, &["content"]) else {
        panic!("no content")
    };
    assert_eq!(content.len(), 1);
    assert_eq!(
        at(&content[0], &["text"]),
        &Json::String(value.to_canonical())
    );
    (at(&result, &["isError"]) == &Json::Bool(false), value)
}

pub fn at<'a>(value: &'a Json, path: &[&str]) -> &'a Json {
    path.iter().fold(value, |value, key| match value {
        Json::Object(fields) => fields
            .get(*key)
            .unwrap_or_else(|| panic!("no `{key}` in {}", value.to_canonical())),
        Json::Array(items) => &items[key.parse::<usize>().unwrap()],
        _ => panic!("no `{key}` in {}", value.to_canonical()),
    })
}

pub fn items(value: &Json) -> &[Json] {
    match value {
        Json::Array(items) => items,
        _ => panic!("not a list: {}", value.to_canonical()),
    }
}

pub fn string(s: &str) -> Json {
    Json::String(s.into())
}

pub fn number(n: usize) -> Json {
    Json::Number(n.to_string())
}

/// Every file under `dir` with its bytes.
pub fn files(dir: &Path) -> BTreeMap<String, Vec<u8>> {
    fn walk(root: &Path, dir: &Path, out: &mut BTreeMap<String, Vec<u8>>) {
        for entry in fs::read_dir(dir).unwrap() {
            let path = entry.unwrap().path();
            if path.is_dir() {
                walk(root, &path, out);
            } else {
                let name = path.strip_prefix(root).unwrap().display().to_string();
                out.insert(name.replace('\\', "/"), fs::read(&path).unwrap());
            }
        }
    }
    let mut out = BTreeMap::new();
    walk(dir, dir, &mut out);
    out
}
