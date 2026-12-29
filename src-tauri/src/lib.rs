// Degrees in folders are the computer app's: the phone app has the account's degrees only.
#[cfg(desktop)]
mod account_link;
#[cfg(desktop)]
mod degree;
#[cfg(desktop)]
mod degrees;
mod notify;

use scholarkit_tauri::{account, crash, links, push};

/// Which app this is, for the code the Scholarkit apps share (packages/tauri-shared).
const APP: scholarkit_tauri::App = scholarkit_tauri::App {
    name: "Waypoint",
    key: "waypoint",
    version: env!("CARGO_PKG_VERSION"),
    slow: &[("/api/waypoint/import", 200)],
    zotero: false,
};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    scholarkit_tauri::start(APP);
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init());

    // The desktop app keeps its window's size and place, and updates itself. The phone app is
    // updated by the store, and sign-in comes back to it through its own link.
    #[cfg(desktop)]
    let builder = builder
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init());
    #[cfg(mobile)]
    let builder = builder
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_iap::init())
        .plugin(tauri_plugin_haptics::init())
        .plugin(tauri_plugin_notifications::init());

    #[cfg(desktop)]
    let builder = builder.invoke_handler(tauri::generate_handler![
        crash::take_last_crash,
        degree::degree_load,
        degree::degree_write_page,
        degree::degree_remove,
        degrees::degrees_list,
        degrees::degrees_create,
        degrees::degrees_opened,
        degrees::degrees_pick,
        degrees::degrees_rename,
        degrees::degrees_trash,
        account::account_signed_in,
        account::account_server,
        account::account_sign_in,
        account::account_cancel_sign_in,
        account::account_sign_out,
        account::server_request,
        account_link::link_load,
        account_link::link_save,
        account_link::link_remove,
        account_link::link_list,
        links::open_in_browser,
        scholarkit_tauri::notify::system_notify,
        notify::notify,
        notify::notify_at,
        notify::notify_cancel_all,
        notify::notify_actions,
        push::notify_permission,
        push::push_token,
        push::push_stop,
    ]);
    // The phone app answers only what it uses: no command reads or writes a folder.
    #[cfg(mobile)]
    let builder = builder.invoke_handler(tauri::generate_handler![
        crash::take_last_crash,
        account::account_signed_in,
        account::account_server,
        account::account_sign_in,
        account::account_cancel_sign_in,
        account::account_sign_out,
        account::server_request,
        links::open_in_browser,
        notify::notify,
        notify::notify_at,
        notify::notify_cancel_all,
        notify::notify_actions,
        push::notify_permission,
        push::push_token,
        push::push_stop,
    ]);

    builder
        .setup(|app| {
            crash::install(app.handle());
            #[cfg(mobile)]
            account::mobile::install(app.handle());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Waypoint");
}
