use std::fs;
use crate::nyx_utils;

//orquester
pub fn startup_config() {
    make_nyx_friends_dir();
    make_json();
}


// Create main folder if not exists
pub fn make_nyx_friends_dir() -> Option<()> {
    let main_path = nyx_utils::get_main_path()?;
    let nyx_friends_path = main_path.join("nyxfriendsservers");

    if !nyx_friends_path.exists() {
        fs::create_dir_all(&nyx_friends_path).ok()?;
    }

    Some(())
}

//make json for servers info
pub fn make_json(){
    let path = nyx_utils::get_main_path().unwrap().join("nyxfriendsservers").join("servers.json");

    if !path.exists() {
        
        fs::write(path, "[]").expect("Failed to create file");
    }
}