mod account;
mod account_link;
mod crash;
mod degree;
mod degrees;
mod links;
mod notify;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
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
        .plugin(tauri_plugin_notifications::init());

    builder
        .setup(|app| {
            crash::install(app.handle());
            #[cfg(mobile)]
            account::mobile::install(app.handle());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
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
            notify::notify,
            notify::notify_at,
            notify::notify_cancel_all,
            notify::notify_actions,
            notify::notify_permission,
            notify::push_token,
            notify::push_stop,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Waypoint");
}
