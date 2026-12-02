use crate::nyx_utils;
use std::path::PathBuf; 
use crate::models::json_models::json_server;
pub fn orquester(){
    add_json();
}

//json
pub fn add_json(){
    const path: PathBuf = nyx_utils::get_json_path().unwrap();


    let json: String = fs::read_to_string(path).unwrap_or_else(|_| "{}".to_string());
    
 
    let mut ids: BTreeMap<u32, json_server> = serde_json::from_str(&json)?;

    let new_id = ids.keys().max().copied().unwrap_or(0) + 1;


    ids.insert(new_id, json_server{
        id: new_id,
        name: "New Server".to_string(),
        version: "1.0.0".to_string(),
        loader: "paper".to_string(),
        ip: "127.0.0.1".to_string()
    });

    let new_json = serde_json::to_string_pretty(&ids)?;
    fs::write(path, new_json)?;

    Ok(new_id)

}

fn set_id()-> i32{

}

pub fn create_folder(){

}
