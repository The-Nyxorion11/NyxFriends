use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize, Debug)]
pub struct json_server{
    id: i32,
    name: String,
    version: String,
    loader: String,
    ip: String,
}