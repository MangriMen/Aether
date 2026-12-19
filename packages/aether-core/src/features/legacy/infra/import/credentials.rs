use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::features::auth::{AccountType, Credential};

use super::username::UsernameV1;

#[derive(Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct CredentialV1 {
    pub id: Uuid,
    pub username: UsernameV1,
    pub account_type: AccountTypeV1,
    #[serde(alias = "active")]
    pub is_active: bool,
    pub access_token: String,
    pub refresh_token: String,
    pub expires: DateTime<Utc>,
}

impl std::fmt::Debug for CredentialV1 {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("CredentialV1")
            .field("id", &self.id)
            .field("username", &self.username)
            .field("account_type", &self.account_type)
            .field("is_active", &self.is_active)
            .field("access_token", &"<redacted>")
            .field("refresh_token", &"<redacted>")
            .field("expires", &self.expires)
            .finish()
    }
}

/// A credential as 0.8 wrote it to `credentials.json`: camelCase fields, `active`, the account
/// type in snake case. Read-only, frozen; no `Debug`, as it holds tokens.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CredentialV0 {
    id: Uuid,
    username: UsernameV1,
    account_type: AccountTypeV0,
    active: bool,
    access_token: String,
    refresh_token: String,
    expires: DateTime<Utc>,
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "snake_case")]
enum AccountTypeV0 {
    Offline,
    Microsoft,
}

impl From<CredentialV0> for Credential {
    fn from(value: CredentialV0) -> Self {
        Self::new(
            value.id,
            value.username.into(),
            match value.account_type {
                AccountTypeV0::Offline => AccountType::Offline,
                AccountTypeV0::Microsoft => AccountType::Microsoft,
            },
            value.active,
            value.access_token,
            value.refresh_token,
            value.expires,
        )
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum AccountTypeV1 {
    Offline,
    Microsoft,
}

impl From<AccountTypeV1> for AccountType {
    fn from(value: AccountTypeV1) -> Self {
        match value {
            AccountTypeV1::Offline => Self::Offline,
            AccountTypeV1::Microsoft => Self::Microsoft,
        }
    }
}

impl From<AccountType> for AccountTypeV1 {
    fn from(value: AccountType) -> Self {
        match value {
            AccountType::Offline => Self::Offline,
            AccountType::Microsoft => Self::Microsoft,
        }
    }
}

impl From<Credential> for CredentialV1 {
    fn from(value: Credential) -> Self {
        Self {
            id: value.id(),
            username: value.username().into(),
            account_type: value.account_type().into(),
            is_active: value.is_active(),
            access_token: value.access_token().to_owned(),
            refresh_token: value.refresh_token().to_owned(),
            expires: value.expires(),
        }
    }
}

impl From<CredentialV1> for Credential {
    fn from(value: CredentialV1) -> Self {
        Self::new(
            value.id,
            value.username.into(),
            value.account_type.into(),
            value.is_active,
            value.access_token,
            value.refresh_token,
            value.expires,
        )
    }
}
