//! Reading a tool's arguments. A refusal names the argument and never repeats its value.

use std::collections::BTreeMap;

use burn_core::receipt::Json;

use super::ToolError;
use crate::{clock, value};

pub struct Args(BTreeMap<String, Json>);

fn wrong(name: &str, what: &str) -> ToolError {
    ToolError::Invalid(format!("`{name}` {what}."))
}

impl Args {
    pub fn new(
        arguments: Json,
        mut known: impl Iterator<Item = &'static str> + Clone,
    ) -> Result<Self, ToolError> {
        let Json::Object(fields) = arguments else {
            return Err(ToolError::Invalid("The arguments aren't an object.".into()));
        };
        let all = known.clone();
        if fields.keys().any(|key| !all.clone().any(|k| k == key)) {
            let names: Vec<_> = known.by_ref().collect();
            return Err(ToolError::Invalid(if names.is_empty() {
                "This tool takes no arguments.".into()
            } else {
                format!("This tool only takes {}.", names.join(", "))
            }));
        }
        Ok(Self(fields))
    }

    pub fn maybe_text(&mut self, name: &str) -> Result<Option<String>, ToolError> {
        match self.0.remove(name) {
            None => Ok(None),
            Some(Json::String(s)) => Ok(Some(s)),
            Some(_) => Err(wrong(name, "isn't a string")),
        }
    }

    pub fn text(&mut self, name: &str) -> Result<String, ToolError> {
        self.maybe_text(name)?
            .ok_or_else(|| wrong(name, "is needed"))
    }

    fn list(&mut self, name: &str, max: usize) -> Result<Vec<String>, ToolError> {
        let items = match self.0.remove(name) {
            None => return Ok(Vec::new()),
            Some(Json::Array(items)) => items,
            Some(_) => return Err(wrong(name, "isn't a list")),
        };
        if items.len() > max {
            return Err(wrong(name, &format!("has more than {max} items")));
        }
        let mut texts = Vec::with_capacity(items.len());
        for item in items {
            let Json::String(s) = item else {
                return Err(wrong(name, "has an item that isn't a string"));
            };
            if !texts.contains(&s) {
                texts.push(s);
            }
        }
        Ok(texts)
    }

    pub fn maybe_address(&mut self, name: &str) -> Result<Option<String>, ToolError> {
        match self.maybe_text(name)? {
            Some(s) if !value::is_address(&s) => Err(wrong(name, "isn't a Solana address")),
            other => Ok(other),
        }
    }

    pub fn address(&mut self, name: &str) -> Result<String, ToolError> {
        self.maybe_address(name)?
            .ok_or_else(|| wrong(name, "is needed"))
    }

    pub fn addresses(&mut self, name: &str, min: usize) -> Result<Vec<String>, ToolError> {
        let items = self.list(name, 50)?;
        if items.iter().any(|s| !value::is_address(s)) {
            return Err(wrong(name, "has an item that isn't a Solana address"));
        }
        if items.len() < min {
            return Err(wrong(
                name,
                &format!("needs at least {min} different addresses"),
            ));
        }
        Ok(items)
    }

    pub fn maybe_signature(&mut self, name: &str) -> Result<Option<String>, ToolError> {
        match self.maybe_text(name)? {
            Some(s) if !value::is_signature(&s) => Err(wrong(name, "isn't a Solana signature")),
            other => Ok(other),
        }
    }

    pub fn signature(&mut self, name: &str) -> Result<String, ToolError> {
        self.maybe_signature(name)?
            .ok_or_else(|| wrong(name, "is needed"))
    }

    /// A receipt's digest, as its hex.
    pub fn digest(&mut self, name: &str) -> Result<String, ToolError> {
        let digest = self.text(name)?;
        value::digest_hex(&digest)
            .map(Into::into)
            .ok_or_else(|| wrong(name, "isn't a sha256: digest"))
    }

    /// Receipts' digests, as hex, at least one.
    pub fn digests(&mut self, name: &str) -> Result<Vec<String>, ToolError> {
        let digests = self.list(name, 50)?;
        if digests.is_empty() {
            return Err(wrong(name, "needs at least one digest"));
        }
        digests
            .iter()
            .map(|d| value::digest_hex(d).map(Into::into))
            .collect::<Option<_>>()
            .ok_or_else(|| wrong(name, "has an item that isn't a sha256: digest"))
    }

    /// A UTC time, in the form [`clock::sortable`] gives.
    pub fn maybe_time(&mut self, name: &str) -> Result<Option<String>, ToolError> {
        match self.maybe_text(name)? {
            None => Ok(None),
            Some(s) if clock::is_utc(&s) => Ok(Some(clock::sortable(&s))),
            Some(_) => Err(wrong(name, "isn't a UTC time such as 2026-12-18T20:21:33Z")),
        }
    }

    pub fn number(
        &mut self,
        name: &str,
        default: usize,
        range: std::ops::RangeInclusive<usize>,
    ) -> Result<usize, ToolError> {
        let number = match self.0.remove(name) {
            None => return Ok(default),
            Some(Json::Number(n)) => n.parse::<usize>().ok(),
            Some(_) => None,
        };
        number.filter(|n| range.contains(n)).ok_or_else(|| {
            wrong(
                name,
                &format!(
                    "isn't a whole number from {} to {}",
                    range.start(),
                    range.end()
                ),
            )
        })
    }

    /// A number from 0 to 1, with up to four decimals, as the case format's claims take it.
    pub fn confidence(&mut self, name: &str) -> Result<Json, ToolError> {
        match self.0.remove(name) {
            Some(Json::Number(n))
                if n == "0"
                    || n == "1"
                    || n.strip_prefix("0.")
                        .is_some_and(|d| d.len() <= 4 && d.bytes().all(|b| b.is_ascii_digit())) =>
            {
                Ok(Json::Number(n))
            }
            _ => Err(wrong(
                name,
                "is a number from 0 to 1, with up to four decimals",
            )),
        }
    }

    pub fn offset(&mut self) -> Result<usize, ToolError> {
        self.number("offset", 0, 0..=usize::from(u16::MAX) * 1024)
    }
}
