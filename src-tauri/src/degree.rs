//! A degree on disk: a folder of Markdown files (see docs/format.md),
//! which the window reads whole and writes one file at a time.

use std::collections::BTreeMap;
use std::fs;
use std::path::{Component, Path, PathBuf};

/// Folders that are never part of a degree.
const SKIP_DIRS: [&str; 1] = ["node_modules"];

/// How deep the window reads: a degree, its years and what is in them.
const MAX_DEPTH: usize = 3;

/// Resolves a path from the window inside the degree, refusing absolute
/// paths, `..` and symlinks that lead out of the folder.
pub(crate) fn resolve(degree_dir: &str, rel_path: &str) -> Result<PathBuf, String> {
    if rel_path.is_empty() {
        return Err("empty path".into());
    }
    let rel = Path::new(rel_path);
    if rel.is_absolute() || rel.components().any(|c| !matches!(c, Component::Normal(_))) {
        return Err("the path must stay inside the degree's folder".into());
    }
    let base = fs::canonicalize(degree_dir)
        .map_err(|e| format!("the degree's folder can't be opened: {e}"))?;
    let target = base.join(rel);
    // Resolve the deepest part that exists (the target, or the folder a
    // new file will land in) and require it inside the degree.
    let mut existing = target.as_path();
    while fs::symlink_metadata(existing).is_err() {
        existing = existing.parent().ok_or("path has no existing parent")?;
    }
    let real = fs::canonicalize(existing).map_err(|e| format!("path not accessible: {e}"))?;
    if !real.starts_with(&base) {
        return Err("the path leads outside the degree's folder".into());
    }
    Ok(target)
}

/// Replaces a file's content atomically: a sibling temp file renamed over
/// the target, so a crash mid-write never leaves half a file.
fn write_atomic(path: &Path, content: &[u8]) -> std::io::Result<()> {
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_default();
    let tmp = path.with_file_name(format!(".{name}.tmp-{}", std::process::id()));
    fs::write(&tmp, content)?;
    fs::rename(&tmp, path).inspect_err(|_| {
        let _ = fs::remove_file(&tmp);
    })
}

fn is_page(name: &str) -> bool {
    name.len() > 3 && name[name.len() - 3..].eq_ignore_ascii_case(".md")
}

fn walk(
    dir: &Path,
    prefix: &str,
    depth: usize,
    pages: &mut BTreeMap<String, String>,
) -> Result<(), String> {
    let read = fs::read_dir(dir).map_err(|e| format!("{}: {e}", dir.display()))?;
    for entry in read.filter_map(Result::ok) {
        let name = entry.file_name().to_string_lossy().to_string();
        if name.starts_with('.') || SKIP_DIRS.contains(&name.as_str()) {
            continue;
        }
        let path = if prefix.is_empty() {
            name.clone()
        } else {
            format!("{prefix}/{name}")
        };
        // Symlinks are left alone: they could lead out of the folder.
        let Ok(kind) = entry.file_type() else {
            continue;
        };
        if kind.is_dir() && depth + 1 < MAX_DEPTH {
            walk(&entry.path(), &path, depth + 1, pages)?;
        } else if kind.is_file() && is_page(&name) {
            // A file that isn't text (not UTF-8) is not a page.
            if let Ok(source) = fs::read_to_string(entry.path()) {
                pages.insert(path, source);
            }
        }
    }
    Ok(())
}

/// Every Markdown file of a degree, by its path in the folder.
pub fn load(degree_dir: &str) -> Result<BTreeMap<String, String>, String> {
    let base = fs::canonicalize(degree_dir)
        .map_err(|e| format!("the degree's folder can't be opened: {e}"))?;
    if !base.is_dir() {
        return Err("the degree is not a folder".into());
    }
    let mut pages = BTreeMap::new();
    walk(&base, "", 0, &mut pages)?;
    Ok(pages)
}

pub fn write_page(degree_dir: &str, path: &str, source: &str) -> Result<(), String> {
    if !is_page(path) {
        return Err("a page's file ends in .md".into());
    }
    let target = resolve(degree_dir, path)?;
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("can't create the folder: {e}"))?;
    }
    write_atomic(&target, source.as_bytes()).map_err(|e| format!("can't write {path}: {e}"))
}

/// Where a deleted file goes.
pub enum Removal {
    /// The system's trash, so a delete can be taken back there.
    Trash,
    /// Gone for good; for tests, which have no trash.
    #[cfg(test)]
    Delete,
}

/// Deletes a page, and then its folder when nothing is left in it but
/// files the system makes, as a year whose last file went.
pub fn remove(degree_dir: &str, path: &str, removal: Removal) -> Result<(), String> {
    if !is_page(path) {
        return Err("only pages are deleted".into());
    }
    let target = resolve(degree_dir, path)?;
    if fs::symlink_metadata(&target).is_err() {
        return Ok(());
    }
    match removal {
        Removal::Trash => {
            #[cfg(desktop)]
            trash::delete(&target).map_err(|e| format!("can't move {path} to the trash: {e}"))?;
            // A phone has no trash, and keeps no degree in a folder.
            #[cfg(mobile)]
            fs::remove_file(&target).map_err(|e| e.to_string())?;
        }
        #[cfg(test)]
        Removal::Delete => fs::remove_file(&target).map_err(|e| e.to_string())?,
    }
    let base = fs::canonicalize(degree_dir).map_err(|e| e.to_string())?;
    if let Some(parent) = target.parent().filter(|parent| *parent != base) {
        let empty = fs::read_dir(parent).is_ok_and(|mut entries| {
            entries.all(|entry| {
                entry.is_ok_and(|entry| {
                    let name = entry.file_name().to_string_lossy().to_string();
                    name == ".DS_Store" || name == "Thumbs.db" || name == "desktop.ini"
                })
            })
        });
        if empty {
            let _ = fs::remove_dir_all(parent);
        }
    }
    Ok(())
}

#[tauri::command]
pub fn degree_load(app: tauri::AppHandle, dir: String) -> Result<BTreeMap<String, String>, String> {
    crate::degrees::check_open(&app, &dir)?;
    load(&dir)
}

#[tauri::command]
pub fn degree_write_page(
    app: tauri::AppHandle,
    dir: String,
    path: String,
    source: String,
) -> Result<(), String> {
    crate::degrees::check_open(&app, &dir)?;
    write_page(&dir, &path, &source)
}

#[tauri::command]
pub fn degree_remove(app: tauri::AppHandle, dir: String, path: String) -> Result<(), String> {
    crate::degrees::check_open(&app, &dir)?;
    remove(&dir, &path, Removal::Trash)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp(name: &str) -> PathBuf {
        let dir =
            std::env::temp_dir().join(format!("waypoint-degree-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        fs::canonicalize(dir).unwrap()
    }

    #[test]
    fn reads_the_pages_of_a_degree_three_levels_deep() {
        let dir = temp("load");
        let d = dir.to_str().unwrap();
        write_page(d, "degree.md", "---\nwaypoint: 1\n---\n").unwrap();
        write_page(d, "Year 1/year.md", "year").unwrap();
        write_page(d, "Year 1/Calculus.md", "course").unwrap();
        write_page(d, "Year 1/notes/Deep.md", "deep").unwrap();
        write_page(d, "Year 1/notes/more/Too deep.md", "too deep").unwrap();
        fs::write(dir.join("Year 1/scan.pdf"), b"%PDF").unwrap();
        fs::create_dir_all(dir.join(".git")).unwrap();
        fs::write(dir.join(".git/HEAD.md"), "hidden").unwrap();
        let pages = load(d).unwrap();
        assert_eq!(
            pages.keys().map(String::as_str).collect::<Vec<_>>(),
            vec![
                "Year 1/Calculus.md",
                "Year 1/notes/Deep.md",
                "Year 1/year.md",
                "degree.md"
            ]
        );
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn keeps_writes_inside_the_folder_and_to_pages() {
        let dir = temp("write");
        let d = dir.to_str().unwrap();
        for bad in ["../out.md", "/etc/x.md", "a/../../b.md", ""] {
            assert!(write_page(d, bad, "x").is_err(), "{bad:?}");
        }
        assert!(write_page(d, "script.js", "x").is_err());
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn removes_a_page_and_the_year_folder_it_leaves_empty() {
        let dir = temp("remove");
        let d = dir.to_str().unwrap();
        write_page(d, "Year 1/year.md", "year").unwrap();
        write_page(d, "Year 1/Calculus.md", "course").unwrap();
        remove(d, "Year 1/Calculus.md", Removal::Delete).unwrap();
        assert!(dir.join("Year 1").is_dir());
        remove(d, "Year 1/year.md", Removal::Delete).unwrap();
        assert!(!dir.join("Year 1").exists());
        // Gone already: nothing to do.
        remove(d, "Year 1/year.md", Removal::Delete).unwrap();
        assert!(remove(d, "Year 2", Removal::Delete).is_err());
        let _ = fs::remove_dir_all(dir);
    }
}
