//! Links: which degree in the account a folder syncs with, and the
//! copy of that degree's document the sync works from
//! (`packages/editor/src/lib/link-sync.ts`). They are kept in the app's
//! data folder, one file per degree folder, so the folder itself holds
//! nothing but the degree. Ported from Binder.

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::Manager;

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Link {
    /// The server the project is on.
    pub server: String,
    pub project_id: String,
    /// The document as of the last sync: a Yjs update, base64.
    pub state: String,
    /// The degree's folder, so the start screen knows which degrees of the
    /// account are on this computer. Empty in links saved before it was kept.
    #[serde(default)]
    pub dir: String,
}

/// The link's file for a degree folder: named after the folder's real
/// path, so the same folder always finds its link.
pub(crate) fn link_file(links_dir: &Path, project_dir: &str) -> Result<PathBuf, String> {
    let real = fs::canonicalize(project_dir)
        .map_err(|e| format!("the degree's folder can't be opened: {e}"))?;
    let digest = Sha256::digest(real.to_string_lossy().as_bytes());
    let name: String = digest.iter().take(16).map(|b| format!("{b:02x}")).collect();
    Ok(links_dir.join(format!("{name}.json")))
}

pub fn load(links_dir: &Path, project_dir: &str, server: &str) -> Result<Option<Link>, String> {
    let file = link_file(links_dir, project_dir)?;
    let Ok(json) = fs::read_to_string(file) else {
        return Ok(None);
    };
    // A link to another server is not this account's.
    Ok(serde_json::from_str::<Link>(&json)
        .ok()
        .filter(|link| link.server == server))
}

pub fn save(links_dir: &Path, project_dir: &str, link: &Link) -> Result<(), String> {
    fs::create_dir_all(links_dir).map_err(|e| e.to_string())?;
    let file = link_file(links_dir, project_dir)?;
    let json = serde_json::to_string(link).map_err(|e| e.to_string())?;
    let tmp = file.with_extension(format!("tmp-{}", std::process::id()));
    fs::write(&tmp, json).map_err(|e| e.to_string())?;
    fs::rename(&tmp, &file).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        e.to_string()
    })
}

pub fn remove(links_dir: &Path, project_dir: &str) -> Result<(), String> {
    match fs::remove_file(link_file(links_dir, project_dir)?) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

pub(crate) fn links_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    Ok(app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("links"))
}

#[tauri::command]
pub fn link_load(app: tauri::AppHandle, dir: String) -> Result<Option<Link>, String> {
    crate::degrees::check_open(&app, &dir)?;
    load(&links_dir(&app)?, &dir, &crate::account::server()?)
}

#[tauri::command]
pub fn link_save(
    app: tauri::AppHandle,
    dir: String,
    project_id: String,
    state: String,
) -> Result<(), String> {
    crate::degrees::check_open(&app, &dir)?;
    let link = Link {
        server: crate::account::server()?,
        project_id,
        state,
        dir: dir.clone(),
    };
    save(&links_dir(&app)?, &dir, &link)
}

#[tauri::command]
pub fn link_remove(app: tauri::AppHandle, dir: String) -> Result<(), String> {
    crate::degrees::check_open(&app, &dir)?;
    remove(&links_dir(&app)?, &dir)
}

/// A degree of the account that is on this computer: its id and its folder.
#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Linked {
    pub project_id: String,
    pub dir: String,
}

/// Every link to the server whose folder is still there.
pub fn list(links_dir: &Path, server: &str) -> Vec<Linked> {
    let Ok(entries) = fs::read_dir(links_dir) else {
        return Vec::new();
    };
    let mut found: Vec<Linked> = entries
        .flatten()
        .filter(|entry| entry.path().extension().is_some_and(|ext| ext == "json"))
        .filter_map(|entry| fs::read_to_string(entry.path()).ok())
        .filter_map(|json| serde_json::from_str::<Link>(&json).ok())
        .filter(|link| {
            link.server == server && !link.dir.is_empty() && Path::new(&link.dir).is_dir()
        })
        .map(|link| Linked {
            project_id: link.project_id,
            dir: link.dir,
        })
        .collect();
    found.sort_by(|a, b| a.dir.cmp(&b.dir));
    found
}

#[tauri::command]
pub fn link_list(app: tauri::AppHandle) -> Result<Vec<Linked>, String> {
    Ok(list(&links_dir(&app)?, &crate::account::server()?))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("waypoint-link-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn saves_loads_and_removes_a_link() {
        let links = temp("links");
        let project = temp("project");
        let dir = project.to_str().unwrap();
        assert_eq!(load(&links, dir, "https://a.example").unwrap(), None);

        let link = Link {
            server: "https://a.example".into(),
            project_id: "p1".into(),
            state: "AAA=".into(),
            dir: dir.into(),
        };
        save(&links, dir, &link).unwrap();
        assert_eq!(load(&links, dir, "https://a.example").unwrap(), Some(link));
        // Another server's account doesn't see it.
        assert_eq!(load(&links, dir, "https://b.example").unwrap(), None);
        // No temp file is left behind.
        assert_eq!(fs::read_dir(&links).unwrap().count(), 1);

        assert_eq!(
            list(&links, "https://a.example"),
            vec![Linked {
                project_id: "p1".into(),
                dir: dir.into()
            }]
        );
        assert_eq!(list(&links, "https://b.example"), vec![]);

        remove(&links, dir).unwrap();
        assert_eq!(load(&links, dir, "https://a.example").unwrap(), None);
        remove(&links, dir).unwrap();
        let _ = fs::remove_dir_all(links);
        let _ = fs::remove_dir_all(project);
    }

    #[test]
    fn finds_the_same_link_through_another_spelling_of_the_folder() {
        let links = temp("links2");
        let project = temp("project2");
        fs::create_dir_all(project.join("sub")).unwrap();
        let plain = project.to_str().unwrap().to_string();
        let roundabout = project.join("sub").join("..").to_str().unwrap().to_string();
        let link = Link {
            server: "s".into(),
            project_id: "p".into(),
            state: String::new(),
            dir: plain.clone(),
        };
        save(&links, &plain, &link).unwrap();
        assert_eq!(load(&links, &roundabout, "s").unwrap(), Some(link));
        let _ = fs::remove_dir_all(links);
        let _ = fs::remove_dir_all(project);
    }
}
