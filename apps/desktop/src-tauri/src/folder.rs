//! Lists and reads one case folder. The page asks by a path inside the case; whatever would leave
//! the folder, by its name or through a link, is refused here.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use serde::Serialize;

/// Past this many files and folders, what was picked isn't one case but the disk around it.
const MOST: usize = 50_000;

#[derive(Debug, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Entry {
    File {
        path: String,
        size: u64,
        /// Milliseconds since 1970: what tells a changed file from the same one.
        modified: u64,
    },
    Folder {
        path: String,
    },
}

/// Why a request was refused, in the words of `CaseSourceErrorCode`, or `failed` with the reason.
#[derive(Debug, PartialEq, Serialize)]
pub struct Refusal {
    pub code: &'static str,
    pub path: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub why: Option<String>,
}

fn refuse(code: &'static str, path: &str) -> Refusal {
    Refusal {
        code,
        path: path.into(),
        why: None,
    }
}

pub fn failed(path: &str, why: impl ToString) -> Refusal {
    Refusal {
        code: "failed",
        path: path.into(),
        why: Some(why.to_string()),
    }
}

/// Other tools' settings and downloads aren't the case, so they are neither listed nor read.
fn is_case_name(name: &str) -> bool {
    !name.starts_with('.') && name != "node_modules"
}

/// Every file and folder of the case. A link is left out: it may lead anywhere.
pub fn list(root: &Path) -> Result<Vec<Entry>, Refusal> {
    let mut entries = Vec::new();
    let mut waiting = vec![(root.to_path_buf(), String::new())];
    while let Some((folder, prefix)) = waiting.pop() {
        for each in fs::read_dir(&folder).map_err(|error| failed(&prefix, error))? {
            let each = each.map_err(|error| failed(&prefix, error))?;
            let name = each.file_name();
            let Some(name) = name.to_str().filter(|name| is_case_name(name)) else {
                continue;
            };
            let path = if prefix.is_empty() {
                name.to_string()
            } else {
                format!("{prefix}/{name}")
            };
            // A file can go between being named and being looked at.
            let Ok(about) = fs::symlink_metadata(each.path()) else {
                continue;
            };
            if about.is_dir() {
                waiting.push((each.path(), path.clone()));
                entries.push(Entry::Folder { path });
            } else if about.is_file() {
                let modified = about
                    .modified()
                    .ok()
                    .and_then(|at| at.duration_since(UNIX_EPOCH).ok())
                    .map_or(0, |since| since.as_millis() as u64);
                entries.push(Entry::File {
                    path,
                    size: about.len(),
                    modified,
                });
            }
            if entries.len() > MOST {
                return Err(failed(
                    "",
                    format!(
                        "it holds more than {MOST} files and folders. Pick the case's own folder"
                    ),
                ));
            }
        }
    }
    Ok(entries)
}

/// The exact bytes of a file of the case.
pub fn read(root: &Path, path: &str) -> Result<Vec<u8>, Refusal> {
    let mut at: PathBuf = root.into();
    let mut is_dir = true;
    for name in path.split('/') {
        // On Windows a colon names a drive, or a stream hidden behind a file.
        if matches!(name, "" | "." | "..") || name.contains(['\\', ':', '\0']) {
            return Err(refuse("invalid-path", path));
        }
        if !is_dir || !is_case_name(name) {
            return Err(refuse("not-found", path));
        }
        at.push(name);
        // Asked about the link itself, so nothing is followed out of the folder.
        let about = match fs::symlink_metadata(&at) {
            Ok(about) if about.is_dir() || about.is_file() => about,
            Ok(_) => return Err(refuse("not-found", path)),
            Err(error) if error.kind() == io::ErrorKind::NotFound => {
                return Err(refuse("not-found", path));
            }
            Err(error) => return Err(failed(path, error)),
        };
        is_dir = about.is_dir();
    }
    if is_dir {
        return Err(refuse("not-a-file", path));
    }
    fs::read(&at).map_err(|error| failed(path, error))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A folder of its own for one test, with a file beside the case that must never be reached.
    struct Case(PathBuf);

    impl Case {
        fn new(name: &str) -> Self {
            let top = std::env::temp_dir().join(format!("burn-{name}-{}", std::process::id()));
            let _ = fs::remove_dir_all(&top);
            fs::create_dir_all(top.join("case/notes")).unwrap();
            fs::create_dir_all(top.join("case/reviews")).unwrap();
            fs::create_dir_all(top.join("case/.git")).unwrap();
            fs::create_dir_all(top.join("case/node_modules")).unwrap();
            fs::create_dir_all(top.join("outside")).unwrap();
            fs::write(top.join("outside/secret.md"), "not the case's").unwrap();
            fs::write(top.join("case/CASE.md"), "# Case\r\n").unwrap();
            fs::write(top.join("case/notes/Ünïcode — 漢字.md"), "names").unwrap();
            fs::write(top.join("case/.env"), "KEY=1").unwrap();
            fs::write(top.join("case/.git/config"), "x").unwrap();
            fs::write(top.join("case/node_modules/a.js"), "x").unwrap();
            Self(top)
        }
        fn root(&self) -> PathBuf {
            self.0.join("case")
        }
        fn paths(&self) -> Vec<String> {
            let mut paths: Vec<_> = list(&self.root())
                .unwrap()
                .into_iter()
                .map(|entry| match entry {
                    Entry::File { path, .. } | Entry::Folder { path } => path,
                })
                .collect();
            paths.sort();
            paths
        }
    }

    impl Drop for Case {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    const PATHS: [&str; 4] = ["CASE.md", "notes", "notes/Ünïcode — 漢字.md", "reviews"];

    #[test]
    fn lists_the_case_and_not_what_tools_leave_in_it() {
        assert_eq!(Case::new("list").paths(), PATHS);
    }

    #[test]
    fn reads_exact_bytes() {
        let case = Case::new("read");
        assert_eq!(read(&case.root(), "CASE.md").unwrap(), b"# Case\r\n");
        assert_eq!(read(&case.root(), PATHS[2]).unwrap(), b"names");
    }

    #[test]
    fn refuses_what_is_not_a_file_of_the_case() {
        let case = Case::new("refuse");
        let outside = case.0.join("outside/secret.md");
        for (path, code) in [
            ("../outside/secret.md", "invalid-path"),
            ("notes/../../outside/secret.md", "invalid-path"),
            ("..\\outside\\secret.md", "invalid-path"),
            (outside.to_str().unwrap(), "invalid-path"),
            ("/CASE.md", "invalid-path"),
            ("C:CASE.md", "invalid-path"),
            ("CASE.md:stream", "invalid-path"),
            ("./CASE.md", "invalid-path"),
            ("notes//CASE.md", "invalid-path"),
            ("", "invalid-path"),
            ("missing.md", "not-found"),
            ("CASE.md/inside", "not-found"),
            (".env", "not-found"),
            (".git/config", "not-found"),
            ("node_modules/a.js", "not-found"),
            ("notes", "not-a-file"),
        ] {
            let got = read(&case.root(), path).unwrap_err();
            assert_eq!(got.code, code, "{path}");
        }
    }

    #[test]
    fn never_follows_a_link_out_of_the_case() {
        let case = Case::new("link");
        let (outside, link) = (case.0.join("outside"), case.root().join("way-out"));
        // A junction needs no rights on Windows, where a symbolic link does.
        #[cfg(windows)]
        let made = std::process::Command::new("cmd")
            .args(["/C", "mklink", "/J"])
            .args([&link, &outside])
            .output()
            .unwrap()
            .status
            .success();
        #[cfg(not(windows))]
        let made = std::os::unix::fs::symlink(&outside, &link).is_ok();
        assert!(made && link.join("secret.md").exists());
        assert_eq!(case.paths(), PATHS);
        let got = read(&case.root(), "way-out/secret.md").unwrap_err();
        assert_eq!(got.code, "not-found");
        // Taken away first, so that clearing up can't reach through it.
        let _ = fs::remove_dir(&link).or_else(|_| fs::remove_file(&link));
    }
}
