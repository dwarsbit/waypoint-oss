// Reminders: a notification from Waypoint, such as the evening before a deadline. The app works
// out when (src/lib/reminders.ts) while it is open; this only shows them. The phone's push token
// and the permission to notify are in packages/tauri-shared (src/push.rs).
//
// The desktop app uses Tauri's notification plugin; the phone app tauri-plugin-notifications, a
// fork of it that can also register for pushes. The two can't both be in a phone app: they share
// Android's classes and iOS's notification delegate. Buttons pressed on a phone's reminder reach
// the app's JavaScript as the plugin's `actionPerformed` event (packages/mobile/src/notifications.ts).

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

/// Where a notification keeps what it reminds of.
const KEY: &str = "key";

/// Shows a notification with a title and a line of text.
#[tauri::command]
pub async fn notify(app: tauri::AppHandle, title: String, body: String) -> Result<(), String> {
    if title.trim().is_empty() {
        return Err("A reminder needs a title.".into());
    }
    let (title, body) = (cut(&title, MAX_TITLE), cut(&body, MAX_BODY));
    #[cfg(desktop)]
    let shown = {
        use tauri_plugin_notification::NotificationExt;
        app.notification().builder().title(title).body(body).show()
    };
    #[cfg(mobile)]
    let shown = {
        use tauri_plugin_notifications::NotificationsExt;
        app.notifications()
            .builder()
            .title(title)
            .body(body)
            .show()
            .await
    };
    shown.map_err(|e| format!("The reminder couldn't be shown: {e}"))
}

/// Schedules a notification for a time (milliseconds since 1970), so it comes when the app is
/// closed: the phone app hands its reminders to the system this way. `id` replaces an earlier one.
/// `kind` names its buttons (see `notify_actions`), and `key` says what it reminds of, for them.
#[tauri::command]
pub async fn notify_at(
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
    let when = time::OffsetDateTime::from_unix_timestamp_nanos(i128::from(at) * 1_000_000)
        .map_err(|e| format!("not a time: {e}"))?;
    let (title, body) = (cut(&title, MAX_TITLE), cut(&body, MAX_BODY));
    #[cfg(desktop)]
    let shown = {
        use tauri_plugin_notification::{NotificationExt, Schedule};
        let mut builder = app
            .notification()
            .builder()
            .id(id)
            .title(title)
            .body(body)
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
        builder.show()
    };
    #[cfg(mobile)]
    let shown = {
        use tauri_plugin_notifications::{NotificationsExt, Schedule};
        let mut builder = app
            .notifications()
            .builder()
            .id(id)
            .title(title)
            .body(body)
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
        builder.show().await
    };
    shown.map_err(|e| format!("The reminder couldn't be set: {e}"))
}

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
        use tauri_plugin_notifications::{Action, ActionType, NotificationsExt};
        let types = kinds
            .into_iter()
            .map(|kind| {
                ActionType::new(
                    kind.id,
                    kind.buttons
                        .into_iter()
                        .map(|button| Action::new(button.id, button.title, button.open))
                        .collect(),
                )
            })
            .collect();
        app.notifications()
            .register_action_types(types)
            .map_err(|e| e.to_string())
    }
    #[cfg(desktop)]
    {
        let _ = (app, kinds);
        Ok(())
    }
}

/// Takes back every reminder set with `notify_at`, before they are set again. The phone asks
/// whether Waypoint may notify after the app's own question (`notify_permission`), not here.
#[tauri::command]
pub fn notify_cancel_all(app: tauri::AppHandle) -> Result<(), String> {
    #[cfg(mobile)]
    {
        use tauri_plugin_notifications::NotificationsExt;
        app.notifications().cancel_all().map_err(|e| e.to_string())
    }
    #[cfg(desktop)]
    {
        let _ = app;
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
