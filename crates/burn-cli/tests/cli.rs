//! BW-05-07: the `burn` binary itself: help for every command, exit codes, and `burn case`.

use std::fs;
use std::path::PathBuf;
use std::process::{Command, Output};

fn burn(args: &[&str]) -> Output {
    Command::new(env!("CARGO_BIN_EXE_burn"))
        .args(args)
        .env(
            "BURN_CACHE",
            std::env::temp_dir().join("burn-cli-test-cache"),
        )
        .output()
        .unwrap()
}

fn stdout(output: &Output) -> String {
    String::from_utf8_lossy(&output.stdout).into_owned()
}

#[test]
fn every_command_has_help() {
    for (args, heading) in [
        (vec!["--help"], "burn: chain reads you can verify"),
        (vec![], "burn: chain reads you can verify"),
        (vec!["fetch", "--help"], "burn fetch: read the chain"),
        (vec!["case", "--help"], "burn case: create or inspect"),
        (vec!["case"], "burn case: create or inspect"),
    ] {
        let output = burn(&args);
        assert_eq!(output.status.code(), Some(0), "{args:?}");
        assert!(
            stdout(&output).starts_with(heading),
            "{args:?}: {}",
            stdout(&output)
        );
        assert!(
            stdout(&output).contains("Exit codes"),
            "{args:?} documents its exit codes"
        );
    }
    assert!(stdout(&burn(&["--version"])).starts_with("burn 0.0.0"));
}

#[test]
fn bad_arguments_exit_1_with_a_reason() {
    let output = burn(&["fetch", "--chain", "solana", "sig"]);
    assert_eq!(output.status.code(), Some(1));
    assert!(String::from_utf8_lossy(&output.stderr).contains("--rpc"));
}

#[test]
fn an_unreachable_endpoint_is_never_printed() {
    let output = burn(&[
        "fetch",
        "--chain",
        "solana",
        "--rpc",
        "http://127.0.0.1:9/?api-key=SECRET",
        "--case",
        std::env::temp_dir()
            .join("burn-cli-unreachable")
            .to_str()
            .unwrap(),
        "5Hfwije2fm1TtUPM3YJ2nokwYEXJFeSz1AjNAB2QSsxt9McjpcAUuCNQ8fPbGJHjxWiDnh7Kn6H3GUjsa9rbH9cv",
    ]);
    assert_eq!(output.status.code(), Some(1));
    let all = format!(
        "{}{}",
        stdout(&output),
        String::from_utf8_lossy(&output.stderr)
    );
    assert!(
        !all.contains("SECRET") && !all.contains("127.0.0.1"),
        "{all}"
    );
}

#[test]
fn case_init_and_show() {
    let dir = std::env::temp_dir().join(format!("burn-cli-case-{}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    let output = burn(&["case", "init", dir.to_str().unwrap()]);
    assert_eq!(output.status.code(), Some(0));
    assert!(dir.join("receipts").is_dir() && dir.join("transfers").is_dir());

    // Git leaves the evidence's bytes alone, and a file someone wrote is never replaced.
    let attributes = dir.join(".gitattributes");
    let written = fs::read_to_string(&attributes).unwrap();
    assert!(written.contains("receipts/** -text"), "{written}");
    fs::write(&attributes, "mine\n").unwrap();
    burn(&["case", "init", dir.to_str().unwrap()]);
    assert_eq!(fs::read_to_string(&attributes).unwrap(), "mine\n");

    let shown = burn(&["case", "show", dir.to_str().unwrap()]);
    assert_eq!(shown.status.code(), Some(0));
    assert!(stdout(&shown).contains("receipts: 0"));
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn case_show_checks_every_receipt() {
    let golden = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../burn-core/tests/case-folder");
    let shown = burn(&["case", "show", golden.to_str().unwrap()]);
    assert_eq!(shown.status.code(), Some(0));
    let text = stdout(&shown);
    assert!(text.contains("receipts: 6 (6 check out)"), "{text}");
    assert!(text.contains("getTransaction: 3"), "{text}");
    assert!(text.contains("transfer tables: 2, 10 transfers"), "{text}");

    // A changed response byte is a mismatch: exit 2.
    let dir = std::env::temp_dir().join(format!("burn-cli-tampered-{}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(dir.join("receipts")).unwrap();
    for entry in fs::read_dir(golden.join("receipts")).unwrap() {
        let path = entry.unwrap().path();
        fs::copy(&path, dir.join("receipts").join(path.file_name().unwrap())).unwrap();
    }
    let response = fs::read_dir(dir.join("receipts"))
        .unwrap()
        .map(|e| e.unwrap().path())
        .find(|p| p.to_string_lossy().ends_with(".response.json"))
        .unwrap();
    let mut bytes = fs::read(&response).unwrap();
    bytes[10] ^= 0x01;
    fs::write(&response, bytes).unwrap();
    let shown = burn(&["case", "show", dir.to_str().unwrap()]);
    assert_eq!(shown.status.code(), Some(2), "{}", stdout(&shown));
    assert!(stdout(&shown).contains("rawDigest"));
    fs::remove_dir_all(dir).unwrap();
}
