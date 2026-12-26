use reqwest::blocking::Client;
use serde::{Deserialize, Serialize};
use std::time::Duration;

const SERVICE: &str = "HamBench";
const ACCOUNT: &str = "hamqth-api-key";
const APP_NAME: &str = "HamBench";

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HamqthKeyStatus {
    pub saved: bool,
    pub available: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct HamqthLookupResult {
    pub status: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub kind: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub city: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub state: Option<String>,
}

#[derive(Debug, Deserialize)]
struct HamqthCallbookResponse {
    nick: Option<String>,
    name: Option<String>,
    qth: Option<String>,
    country: Option<String>,
    address: Option<HamqthAddress>,
}

#[derive(Debug, Deserialize)]
struct HamqthAddress {
    city: Option<String>,
    country: Option<String>,
}

fn keyring_entry() -> Result<keyring::Entry, String> {
    keyring::Entry::new(SERVICE, ACCOUNT).map_err(|_| "Couldn't save the key in this computer's keychain".to_string())
}

fn read_api_key() -> Option<String> {
    let entry = keyring_entry().ok()?;
    let key = entry.get_password().ok()?;
    let trimmed = key.trim();

    if trimmed.is_empty() {
        None
    } else {
        Some(trimmed.to_string())
    }
}

fn percent_encode_callsign(value: &str) -> String {
    value
        .bytes()
        .map(|byte| match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => (byte as char).to_string(),
            _ => format!("%{byte:02X}"),
        })
        .collect()
}

fn http_client() -> Result<Client, String> {
    Client::builder()
        .timeout(Duration::from_secs(8))
        .build()
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn hamqth_key_set(key: String) -> Result<(), String> {
    let trimmed = key.trim();

    if trimmed.is_empty() {
        return Err("Enter an API key.".to_string());
    }

    let entry = keyring_entry()?;
    entry
        .set_password(trimmed)
        .map_err(|_| "Couldn't save the key in this computer's keychain".to_string())
}

#[tauri::command]
pub fn hamqth_key_status() -> HamqthKeyStatus {
    let available = keyring_entry().is_ok();
    let saved = available && read_api_key().is_some();

    HamqthKeyStatus { saved, available }
}

#[tauri::command]
pub fn hamqth_key_delete() -> Result<(), String> {
    let entry = keyring_entry()?;
    entry
        .delete_credential()
        .map_err(|_| "Couldn't remove the key from this computer's keychain".to_string())
}

fn lookup_callbook(client: &Client, callsign: &str, api_key: &str) -> HamqthLookupResult {
    let encoded = percent_encode_callsign(callsign);
    let url = format!(
        "https://www.hamqth.com/api/v2/callbook/{}?app={}",
        encoded,
        percent_encode_callsign(APP_NAME)
    );

  let response = match client
        .get(&url)
        .header("Authorization", format!("Bearer {}", api_key))
        .send()
    {
        Ok(response) => response,
        Err(_) => {
            return HamqthLookupResult {
                status: "error".to_string(),
                name: None,
                kind: None,
                city: None,
                state: None,
            };
        }
    };

    let status = response.status();

    if status.as_u16() == 401 {
        return HamqthLookupResult {
            status: "unauthorized".to_string(),
            name: None,
            kind: None,
            city: None,
            state: None,
        };
    }

    if status.as_u16() == 404 {
        return HamqthLookupResult {
            status: "not_found".to_string(),
            name: None,
            kind: None,
            city: None,
            state: None,
        };
    }

    if status.as_u16() == 429 {
        return HamqthLookupResult {
            status: "rate_limited".to_string(),
            name: None,
            kind: None,
            city: None,
            state: None,
        };
    }

    if !status.is_success() {
        return HamqthLookupResult {
            status: "error".to_string(),
            name: None,
            kind: None,
            city: None,
            state: None,
        };
    }

    let payload: HamqthCallbookResponse = match response.json() {
        Ok(value) => value,
        Err(_) => {
            return HamqthLookupResult {
                status: "error".to_string(),
                name: None,
                kind: None,
                city: None,
                state: None,
            };
        }
    };

    let nick = payload.nick.as_deref().map(str::trim).filter(|text| !text.is_empty());
    let legal = payload.name.as_deref().map(str::trim).filter(|text| !text.is_empty());
    let name = nick.or(legal);

    let city = payload
        .address
        .as_ref()
        .and_then(|address| address.city.as_deref())
        .map(str::trim)
        .filter(|text| !text.is_empty())
        .map(str::to_string)
        .or_else(|| {
            payload
                .qth
                .as_deref()
                .map(str::trim)
                .filter(|text| !text.is_empty())
                .map(str::to_string)
        });

    let state = payload
        .address
        .as_ref()
        .and_then(|address| address.country.as_deref())
        .map(str::trim)
        .filter(|text| !text.is_empty())
        .map(str::to_string)
        .or_else(|| {
            payload
                .country
                .as_deref()
                .map(str::trim)
                .filter(|text| !text.is_empty())
                .map(str::to_string)
        });

    if name.is_none() {
        return HamqthLookupResult {
            status: "not_found".to_string(),
            name: None,
            kind: None,
            city,
            state,
        };
    }

    HamqthLookupResult {
        status: "found".to_string(),
        name: name.map(str::to_string),
        kind: Some("person".to_string()),
        city,
        state,
    }
}

#[tauri::command]
pub fn hamqth_lookup(callsign: String) -> HamqthLookupResult {
    let normalized = callsign.trim().to_uppercase();

    let Some(api_key) = read_api_key() else {
        return HamqthLookupResult {
            status: "unauthorized".to_string(),
            name: None,
            kind: None,
            city: None,
            state: None,
        };
    };

    let Ok(client) = http_client() else {
        return HamqthLookupResult {
            status: "error".to_string(),
            name: None,
            kind: None,
            city: None,
            state: None,
        };
    };

    lookup_callbook(&client, &normalized, &api_key)
}

#[tauri::command]
pub fn hamqth_test() -> HamqthLookupResult {
    hamqth_lookup("W1AW".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_hamqth_payload_name_preference() {
        let payload = HamqthCallbookResponse {
            nick: Some("Petr".to_string()),
            name: Some("Petr Hlozek".to_string()),
            qth: Some("Neratovice".to_string()),
            country: Some("Czech Republic".to_string()),
            address: Some(HamqthAddress {
                city: Some("Neratovice".to_string()),
                country: Some("Czech Republic".to_string()),
            }),
        };

        let nick = payload
            .nick
            .as_deref()
            .map(str::trim)
            .filter(|text| !text.is_empty());
        let legal = payload.name.as_deref().map(str::trim).filter(|text| !text.is_empty());

        assert_eq!(nick.or(legal), Some("Petr"));
    }
}