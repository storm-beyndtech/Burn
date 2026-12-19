//! Burn's core (ADR-025): receipts and their canonical hash, the chain adapter trait,
//! the receipt cache, the case-folder writer and `burn verify`.

pub mod cache;
pub mod case;
pub mod chain;
pub mod receipt;
pub mod verify;
