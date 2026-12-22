//! Git status for a project folder (2.8b, US-8): branch, ahead/behind its upstream, how many files
//! are changed, and the last commit. Read-only and offline: it never fetches, never writes to the
//! repository, and never asks for or touches credentials. Helium reads a repo and hands off to a
//! real tool (VS Code, GitHub Desktop) for everything else.
//!
//! Uses libgit2 through `git2` (decision 027): built in, with its network parts unused, since
//! Helium never calls any fetch, push or remote function.
//!
//! Only the project folder itself is opened as a repository (no search upwards), so a project
//! that is a subfolder of some other repo reports "not a git repository" instead of reading
//! files outside the project.

use git2::{BranchType, ErrorCode, Repository, RepositoryOpenFlags, Status, StatusOptions};
use serde_json::{json, Value};
use std::path::Path;
use std::time::Instant;

/// Longest commit summary sent to the page, in characters.
const MAX_SUMMARY: usize = 200;

/// The status as the page shows it. `{ repo: false }` when the folder is not a repository.
pub fn read(root: &Path) -> Result<Value, String> {
    let started = Instant::now();
    let repo = match Repository::open_ext(
        root,
        RepositoryOpenFlags::NO_SEARCH,
        std::iter::empty::<&std::ffi::OsStr>(),
    ) {
        Ok(r) => r,
        Err(e) if e.code() == ErrorCode::NotFound => return Ok(json!({ "repo": false })),
        Err(e) if e.code() == ErrorCode::Owner => {
            return Err(format!(
                "Git says this folder belongs to another user account, so it will not read it. \
                 If it is yours, run this once in a terminal: git config --global --add safe.directory \"{}\"",
                root.to_string_lossy().replace('\\', "/")
            ))
        }
        Err(e) => return Err(format!("This folder's git data could not be read: {}", e.message())),
    };
    if repo.is_bare() {
        return Ok(json!({ "repo": true, "bare": true }));
    }

    let detached = repo.head_detached().unwrap_or(false);
    // HEAD's own target, so a new repo with no commits still shows its branch name
    let branch = repo
        .find_reference("HEAD")
        .ok()
        .and_then(|h| h.symbolic_target().ok().flatten().map(str::to_owned))
        .and_then(|t| t.strip_prefix("refs/heads/").map(str::to_owned));
    let head = repo.head().ok().and_then(|h| h.target());
    let unborn = head.is_none() && !detached;

    let mut upstream = Value::Null;
    if let (Some(name), Some(local)) = (branch.as_deref(), head) {
        if let Ok(up) = repo
            .find_branch(name, BranchType::Local)
            .and_then(|b| b.upstream())
        {
            let up_name = up.name().ok().flatten().unwrap_or("").to_string();
            if let Some(remote) = up.get().target() {
                if let Ok((ahead, behind)) = repo.graph_ahead_behind(local, remote) {
                    upstream = json!({ "name": up_name, "ahead": ahead, "behind": behind });
                }
            }
        }
    }

    let mut opts = StatusOptions::new();
    opts.include_untracked(true)
        .recurse_untracked_dirs(true)
        .include_ignored(false)
        .exclude_submodules(true)
        .renames_head_to_index(false);
    let statuses = repo
        .statuses(Some(&mut opts))
        .map_err(|e| format!("Git status could not be read: {}", e.message()))?;
    let (mut staged, mut changed, mut untracked, mut conflicted) = (0u32, 0u32, 0u32, 0u32);
    for e in statuses.iter() {
        let s = e.status();
        if s.contains(Status::CONFLICTED) {
            conflicted += 1;
            continue;
        }
        if s.intersects(
            Status::INDEX_NEW
                | Status::INDEX_MODIFIED
                | Status::INDEX_DELETED
                | Status::INDEX_RENAMED
                | Status::INDEX_TYPECHANGE,
        ) {
            staged += 1;
        }
        if s.intersects(
            Status::WT_MODIFIED | Status::WT_DELETED | Status::WT_RENAMED | Status::WT_TYPECHANGE,
        ) {
            changed += 1;
        }
        if s.contains(Status::WT_NEW) {
            untracked += 1;
        }
    }

    let last = head.and_then(|id| repo.find_commit(id).ok()).map(|c| {
        let summary: String = c
            .summary()
            .ok()
            .flatten()
            .unwrap_or("")
            .chars()
            .take(MAX_SUMMARY)
            .collect();
        json!({ "summary": summary, "time": c.time().seconds(), "id": c.id().to_string()[..7].to_string() })
    });

    let state = match repo.state() {
        git2::RepositoryState::Clean => "",
        git2::RepositoryState::Merge => "merging",
        git2::RepositoryState::Revert | git2::RepositoryState::RevertSequence => "reverting",
        git2::RepositoryState::CherryPick | git2::RepositoryState::CherryPickSequence => {
            "cherry-picking"
        }
        git2::RepositoryState::Bisect => "bisecting",
        _ => "rebasing",
    };

    Ok(json!({
        "repo": true,
        "branch": branch,
        "detached": detached,
        "unborn": unborn,
        "upstream": upstream,
        "staged": staged,
        "changed": changed,
        "untracked": untracked,
        "conflicted": conflicted,
        "last": last,
        "state": state,
        "ms": started.elapsed().as_millis() as u64,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use git2::{Signature, Time};
    use std::fs;
    use std::path::PathBuf;

    fn tmp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("helium-git-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    fn commit(repo: &Repository, file: &str, text: &str, msg: &str) -> git2::Oid {
        let root = repo.workdir().unwrap().to_path_buf();
        fs::write(root.join(file), text).unwrap();
        let mut idx = repo.index().unwrap();
        idx.add_path(Path::new(file)).unwrap();
        idx.write().unwrap();
        let tree = repo.find_tree(idx.write_tree().unwrap()).unwrap();
        let sig =
            Signature::new("Tester", "t@example.invalid", &Time::new(1_800_000_000, 0)).unwrap();
        let parents: Vec<git2::Commit> = repo
            .head()
            .ok()
            .and_then(|h| h.target())
            .map(|o| repo.find_commit(o).unwrap())
            .into_iter()
            .collect();
        let refs: Vec<&git2::Commit> = parents.iter().collect();
        repo.commit(Some("HEAD"), &sig, &sig, msg, &tree, &refs)
            .unwrap()
    }

    #[test]
    fn not_a_repository_and_no_search_upwards() {
        let d = tmp("plain");
        assert_eq!(read(&d).unwrap(), json!({ "repo": false }));
        let r = Repository::init(&d).unwrap();
        commit(&r, "a.txt", "a", "first");
        let sub = d.join("sub");
        fs::create_dir_all(&sub).unwrap();
        assert_eq!(
            read(&sub).unwrap()["repo"],
            false,
            "a subfolder does not read the repo above it"
        );
    }

    #[test]
    fn a_new_repository_with_no_commits() {
        let d = tmp("unborn");
        Repository::init(&d).unwrap();
        fs::write(d.join("new.lua"), "x").unwrap();
        let s = read(&d).unwrap();
        assert_eq!(s["repo"], true);
        assert_eq!(s["unborn"], true);
        assert!(
            s["branch"].is_string(),
            "the branch name is known before the first commit"
        );
        assert_eq!(s["untracked"], 1);
        assert!(s["last"].is_null());
    }

    #[test]
    fn changes_ahead_behind_and_last_commit() {
        let up_dir = tmp("upstream");
        let up = Repository::init(&up_dir).unwrap();
        commit(&up, "a.txt", "1", "one");
        commit(&up, "b.txt", "2", "two");
        let d = tmp("clone");
        let repo = Repository::clone(up_dir.to_str().unwrap(), &d).unwrap();
        // one commit here the upstream does not have, and one there this clone has not fetched
        commit(&repo, "c.txt", "3", "local three");
        commit(&up, "d.txt", "4", "remote four");
        let mut remote = repo.find_remote("origin").unwrap();
        remote.fetch(&[] as &[&str], None, None).unwrap(); // local file transport, test only
        fs::write(d.join("a.txt"), "changed").unwrap();
        fs::write(d.join("b.txt"), "staged").unwrap();
        let mut idx = repo.index().unwrap();
        idx.add_path(Path::new("b.txt")).unwrap();
        idx.write().unwrap();
        fs::create_dir_all(d.join("new/deep")).unwrap();
        fs::write(d.join("new/deep/x.lua"), "x").unwrap();
        fs::write(d.join(".gitignore"), "ignored.log\n").unwrap();
        fs::write(d.join("ignored.log"), "x").unwrap();
        let s = read(&d).unwrap();
        assert_eq!(s["detached"], false);
        assert_eq!(s["unborn"], false);
        assert_eq!(s["upstream"]["ahead"], 1, "{s}");
        assert_eq!(s["upstream"]["behind"], 1, "{s}");
        assert!(s["upstream"]["name"]
            .as_str()
            .unwrap()
            .starts_with("origin/"));
        assert_eq!(s["changed"], 1, "{s}");
        assert_eq!(s["staged"], 1, "{s}");
        assert_eq!(
            s["untracked"], 2,
            "new/deep/x.lua and .gitignore, not ignored.log: {s}"
        );
        assert_eq!(s["last"]["summary"], "local three");
        assert_eq!(s["last"]["time"], 1_800_000_000);
        assert_eq!(s["last"]["id"].as_str().unwrap().len(), 7);
        assert_eq!(s["state"], "");
    }

    #[test]
    fn a_detached_head_has_no_branch() {
        let d = tmp("detached");
        let r = Repository::init(&d).unwrap();
        let first = commit(&r, "a.txt", "1", "one");
        commit(&r, "a.txt", "2", "two");
        r.set_head_detached(first).unwrap();
        r.checkout_head(Some(git2::build::CheckoutBuilder::new().force()))
            .unwrap();
        let s = read(&d).unwrap();
        assert_eq!(s["detached"], true);
        assert!(s["branch"].is_null());
        assert!(s["upstream"].is_null());
        assert_eq!(s["last"]["summary"], "one");
    }

    #[test]
    fn reading_does_not_change_the_repository() {
        let d = tmp("readonly");
        let r = Repository::init(&d).unwrap();
        commit(&r, "a.txt", "1", "one");
        fs::write(d.join("a.txt"), "2").unwrap();
        let snapshot = |p: &Path| -> Vec<(PathBuf, u64)> {
            let mut out = Vec::new();
            let mut stack = vec![p.join(".git")];
            while let Some(x) = stack.pop() {
                for e in fs::read_dir(&x).unwrap().flatten() {
                    let m = e.metadata().unwrap();
                    if m.is_dir() {
                        stack.push(e.path())
                    } else {
                        out.push((e.path(), m.len()))
                    }
                }
            }
            out.sort();
            out
        };
        let before = snapshot(&d);
        for _ in 0..3 {
            read(&d).unwrap();
        }
        // every file under .git, the index included, keeps its size, and no file is added
        assert_eq!(before, snapshot(&d));
    }
}
