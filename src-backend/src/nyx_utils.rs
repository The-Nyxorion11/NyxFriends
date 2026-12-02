use std::path::PathBuf; 

pub fn get_main_path()-> Option<PathBuf>{
    #[cfg(target_os = "windows")]
    {
        // get C:\Users\<Usuario>\AppData\Roaming\
        dirs::data_dir()
    }

    #[cfg(target_os = "macos")]
    {
        // get /Users/<Usuario>/Library/Application Support/
        dirs::data_dir()
    }

    #[cfg(target_os = "linux")]
    {
        // get /home/user/
        dirs::home_dir()
    }

}

pub fn get_json_path()-> Option<PathBuf>{
    let path = get_main_path().unwrap().join("nyxfriendsservers").join("servers.json");
    Some(path)
}