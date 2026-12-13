// Reminders: a notification from Waypoint, such as the evening before a deadline. The app works
// out when (src/lib/reminders.ts) while it is open; this only shows them.

/// The longest title and text a notification gets: the system cuts them shorter anyway.
const MAX_TITLE: usize = 120;
const MAX_BODY: usize = 400;

/// A text cut to `max` characters, with an ellipsis when it was longer.
fn cut(text: &str, max: usize) -> String {
    let text = text.trim();
    if text.chars().count() <= max {
        return text.to_string();
    }
    let mut short: String = text.chars().take(max - 1).collect();
    short.push('…');
    short
}

/// Shows a notification with a title and a line of text.
#[tauri::command]
pub fn notify(app: tauri::AppHandle, title: String, body: String) -> Result<(), String> {
    use tauri_plugin_notification::NotificationExt;
    if title.trim().is_empty() {
        return Err("A reminder needs a title.".into());
    }
    app.notification()
        .builder()
        .title(cut(&title, MAX_TITLE))
        .body(cut(&body, MAX_BODY))
        .show()
        .map_err(|e| format!("The reminder couldn't be shown: {e}"))
}

/// Schedules a notification for a time (milliseconds since 1970), so it comes when the app is
/// closed: the phone app hands its reminders to the system this way. `id` replaces an earlier one.
/// `kind` names its buttons (see `notify_actions`), and `key` says what it reminds of, for them.
#[tauri::command]
pub fn notify_at(
    app: tauri::AppHandle,
    id: i32,
    title: String,
    body: String,
    at: i64,
    kind: Option<String>,
    key: Option<String>,
) -> Result<(), String> {
    if title.trim().is_empty() {
        return Err("A reminder needs a title.".into());
    }
    schedule(&app, id, &title, &body, at, kind.as_deref(), key.as_deref())
}

fn schedule(
    app: &tauri::AppHandle,
    id: i32,
    title: &str,
    body: &str,
    at: i64,
    kind: Option<&str>,
    key: Option<&str>,
) -> Result<(), String> {
    use tauri_plugin_notification::{NotificationExt, Schedule};
    let when = time::OffsetDateTime::from_unix_timestamp_nanos(i128::from(at) * 1_000_000)
        .map_err(|e| format!("not a time: {e}"))?;
    let mut builder = app
        .notification()
        .builder()
        .id(id)
        .title(cut(title, MAX_TITLE))
        .body(cut(body, MAX_BODY))
        .schedule(Schedule::At {
            date: when,
            repeating: false,
            allow_while_idle: true,
        });
    if let Some(kind) = kind {
        builder = builder.action_type_id(kind);
    }
    if let Some(key) = key {
        builder = builder.extra(KEY, key);
    }
    builder
        .show()
        .map_err(|e| format!("The reminder couldn't be set: {e}"))
}

/// Where a notification keeps what it reminds of.
const KEY: &str = "key";
/// The button that shows a reminder again an hour later, without opening the app.
#[cfg(mobile)]
const LATER: &str = "later";
/// How much later.
#[cfg(mobile)]
const LATER_MS: i64 = 60 * 60 * 1000;
/// Ids of reminders shown again start here, clear of those the app sets (1 to 64).
#[cfg(mobile)]
const AGAIN_ID: i32 = 1_000;

/// A kind of notification and its buttons, such as a deadline's "Mark done".
#[derive(serde::Deserialize)]
#[cfg_attr(desktop, allow(dead_code))]
pub struct NoticeKind {
    id: String,
    buttons: Vec<NoticeButton>,
}

#[derive(serde::Deserialize)]
#[cfg_attr(desktop, allow(dead_code))]
pub struct NoticeButton {
    id: String,
    title: String,
    /// Opens the app, to do what the button says there.
    #[serde(default)]
    open: bool,
}

/// Sets the buttons of each kind of notification, in the app's language. The phone only.
#[tauri::command]
pub fn notify_actions(app: tauri::AppHandle, kinds: Vec<NoticeKind>) -> Result<(), String> {
    #[cfg(mobile)]
    {
        use tauri_plugin_notification::{Action, ActionType, NotificationExt};
        let types = kinds
            .into_iter()
            .map(|kind| {
                ActionType::builder(kind.id)
                    .actions(
                        kind.buttons
                            .into_iter()
                            .map(|button| {
                                Action::builder(button.id, button.title)
                                    .foreground(button.open)
                                    .build()
                            })
                            .collect(),
                    )
                    .build()
            })
            .collect();
        app.notification()
            .register_action_types(types)
            .map_err(|e| e.to_string())
    }
    #[cfg(desktop)]
    {
        let _ = (app, kinds);
        Ok(())
    }
}

/// A button pressed on a reminder, for the app to act on: "done" and what it reminds of.
#[derive(Clone, serde::Serialize)]
pub struct Pressed {
    action: String,
    key: String,
}

/// The buttons pressed that the app hasn't acted on yet: it may still be starting.
#[derive(Default)]
pub struct PressedList(std::sync::Mutex<Vec<Pressed>>);

/// Listens for the buttons on reminders: "Remind me in 1 hour" sets it again on its own, the
/// others wait for the app, which is told with the `notice-action` event. The phone only.
#[cfg(mobile)]
pub fn install(app: &tauri::AppHandle) {
    use tauri::{Emitter, Manager};
    use tauri_plugin_notification::NotificationExt;
    app.manage(PressedList::default());
    let handle = app.clone();
    let listening = app.notification().on_action(move |performed| {
        let Some(notice) = performed.notification() else {
            return;
        };
        let key = notice
            .extra()
            .get(KEY)
            .and_then(|value| value.as_str())
            .unwrap_or_default()
            .to_string();
        match performed.action_id() {
            "tap" | "dismiss" => {}
            LATER => {
                let at = time::OffsetDateTime::now_utc().unix_timestamp() * 1000 + LATER_MS;
                let id = AGAIN_ID + notice.id().rem_euclid(AGAIN_ID);
                let _ = schedule(
                    &handle,
                    id,
                    notice.title().unwrap_or_default(),
                    notice.body().unwrap_or_default(),
                    at,
                    notice.action_type_id(),
                    Some(&key),
                );
            }
            action => {
                if let Some(list) = handle.try_state::<PressedList>() {
                    if let Ok(mut pressed) = list.0.lock() {
                        pressed.push(Pressed {
                            action: action.to_string(),
                            key,
                        });
                    }
                }
                let _ = handle.emit("notice-action", ());
            }
        }
    });
    if let Err(error) = listening {
        eprintln!("Reminder buttons won't work: {error}");
    }
}

/// The buttons pressed since the app last asked, oldest first.
#[tauri::command]
pub fn notify_take_actions(app: tauri::AppHandle) -> Vec<Pressed> {
    use tauri::Manager;
    app.try_state::<PressedList>()
        .and_then(|list| {
            list.0
                .lock()
                .ok()
                .map(|mut pressed| pressed.drain(..).collect())
        })
        .unwrap_or_default()
}

/// Takes back every reminder set with `notify_at`, before they are set again.
#[tauri::command]
pub fn notify_cancel_all(app: tauri::AppHandle) -> Result<(), String> {
    use tauri_plugin_notification::NotificationExt;
    #[cfg(mobile)]
    {
        // The first time, the phone asks whether Waypoint may send notifications.
        use tauri::plugin::PermissionState;
        let notification = app.notification();
        if notification.permission_state().map_err(|e| e.to_string())? != PermissionState::Granted {
            notification
                .request_permission()
                .map_err(|e| e.to_string())?;
        }
        notification.cancel_all().map_err(|e| e.to_string())
    }
    #[cfg(desktop)]
    {
        let _ = app.notification();
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::cut;

    #[test]
    fn cuts_long_texts() {
        assert_eq!(cut("  Essay 2  ", 10), "Essay 2");
        assert_eq!(cut("Literature review", 10), "Literatur…");
        assert_eq!(cut("ééééé", 5), "ééééé");
    }
}
