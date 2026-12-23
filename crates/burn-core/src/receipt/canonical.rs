//! Strict JSON parsing and the canonical form receipts are hashed in (see README.md).

use std::collections::BTreeMap;
use std::fmt;

/// The deepest nesting accepted. Deeper input is rejected instead of risking the stack.
pub const MAX_DEPTH: usize = 256;

/// The longest number written out in plain form; longer ones use an exponent.
const PLAIN_DIGITS: i64 = 100;

/// A parsed JSON value. Objects are keyed in code-point order, so writing one out is canonical.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Json {
    Null,
    Bool(bool),
    /// A number in canonical text form (see [`canonical_number`]), never a float.
    Number(String),
    String(String),
    Array(Vec<Json>),
    Object(BTreeMap<String, Json>),
}

/// Why input couldn't be read as JSON, and where.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CanonicalError {
    /// Byte offset into the input.
    pub offset: usize,
    pub kind: ErrorKind,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ErrorKind {
    InvalidUtf8,
    UnexpectedEnd,
    UnexpectedByte(u8),
    InvalidNumber,
    InvalidEscape,
    /// A `\u` escape for half a surrogate pair. It names no character, so it can't be kept.
    LoneSurrogate,
    /// A raw control character inside a string.
    ControlCharacter,
    /// The same key twice in one object. Readers disagree on which wins, so neither is guessed.
    DuplicateKey(String),
    TooDeep,
    TrailingData,
}

impl fmt::Display for CanonicalError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match &self.kind {
            ErrorKind::InvalidUtf8 => write!(f, "invalid UTF-8")?,
            ErrorKind::UnexpectedEnd => write!(f, "unexpected end of input")?,
            ErrorKind::UnexpectedByte(b) => write!(f, "unexpected byte 0x{b:02x}")?,
            ErrorKind::InvalidNumber => write!(f, "invalid number")?,
            ErrorKind::InvalidEscape => write!(f, "invalid escape")?,
            ErrorKind::LoneSurrogate => write!(f, "lone surrogate escape")?,
            ErrorKind::ControlCharacter => write!(f, "control character in a string")?,
            ErrorKind::DuplicateKey(k) => write!(f, "duplicate key {k:?}")?,
            ErrorKind::TooDeep => write!(f, "nested deeper than {MAX_DEPTH}")?,
            ErrorKind::TrailingData => write!(f, "data after the value")?,
        }
        write!(f, " at byte {}", self.offset)
    }
}

impl std::error::Error for CanonicalError {}

/// Parses one JSON value (RFC 8259) from `bytes`, strictly.
pub fn parse(bytes: &[u8]) -> Result<Json, CanonicalError> {
    let text = std::str::from_utf8(bytes).map_err(|e| CanonicalError {
        offset: e.valid_up_to(),
        kind: ErrorKind::InvalidUtf8,
    })?;
    let mut parser = Parser {
        s: text.as_bytes(),
        i: 0,
    };
    parser.ws();
    let value = parser.value(0)?;
    parser.ws();
    if parser.i != parser.s.len() {
        return Err(parser.err(ErrorKind::TrailingData));
    }
    Ok(value)
}

impl Json {
    /// The canonical text: no whitespace, keys in code-point order, canonical numbers and strings.
    pub fn to_canonical(&self) -> String {
        let mut out = String::new();
        self.write_canonical(&mut out);
        out
    }

    fn write_canonical(&self, out: &mut String) {
        match self {
            Json::Null => out.push_str("null"),
            Json::Bool(b) => out.push_str(if *b { "true" } else { "false" }),
            Json::Number(n) => out.push_str(n),
            Json::String(s) => write_string(s, out),
            Json::Array(items) => {
                out.push('[');
                for (k, item) in items.iter().enumerate() {
                    if k > 0 {
                        out.push(',');
                    }
                    item.write_canonical(out);
                }
                out.push(']');
            }
            Json::Object(map) => {
                out.push('{');
                for (k, (key, value)) in map.iter().enumerate() {
                    if k > 0 {
                        out.push(',');
                    }
                    write_string(key, out);
                    out.push(':');
                    value.write_canonical(out);
                }
                out.push('}');
            }
        }
    }
}

fn write_string(s: &str, out: &mut String) {
    out.push('"');
    for c in s.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\u{8}' => out.push_str("\\b"),
            '\u{c}' => out.push_str("\\f"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if (c as u32) < 0x20 => out.push_str(&format!("\\u{:04x}", c as u32)),
            c => out.push(c),
        }
    }
    out.push('"');
}

/// The canonical text of a JSON number literal, or `None` if it isn't one.
///
/// The value is kept exactly, however large. Every spelling of one value gives one text:
/// no sign on zero, no leading or trailing zeros, no exponent while the plain form has at most
/// 100 digits, and otherwise `d.ddde±n` with one digit before the point.
pub fn canonical_number(literal: &str) -> Option<String> {
    let (negative, rest) = match literal.strip_prefix('-') {
        Some(rest) => (true, rest),
        None => (false, literal),
    };
    let (mantissa, exponent) = match rest.find(['e', 'E']) {
        Some(k) => (&rest[..k], rest[k + 1..].parse::<i64>().ok()?),
        None => (rest, 0),
    };
    let (int_part, frac_part) = mantissa.split_once('.').unwrap_or((mantissa, ""));
    let grammar = !int_part.is_empty()
        && int_part.bytes().all(|b| b.is_ascii_digit())
        && (int_part == "0" || !int_part.starts_with('0'))
        && frac_part.bytes().all(|b| b.is_ascii_digit())
        && (frac_part.is_empty() == !mantissa.contains('.'));
    if !grammar {
        return None;
    }
    // value = digits × 10^e
    let all = format!("{int_part}{frac_part}");
    let digits = all.trim_start_matches('0');
    if digits.is_empty() {
        return Some("0".into());
    }
    let significant = digits.trim_end_matches('0');
    let e = exponent
        .checked_sub(i64::try_from(frac_part.len()).ok()?)?
        .checked_add(i64::try_from(digits.len() - significant.len()).ok()?)?;
    let n = i64::try_from(significant.len()).ok()?;
    let sign = if negative { "-" } else { "" };
    let point = n.checked_add(e)?; // digits before the decimal point
    // Digits the plain form would need: an integer, a number with digits on both sides of the
    // point, or one that starts "0." followed by zeros.
    let plain = if e >= 0 {
        point
    } else if point > 0 {
        n
    } else {
        n - point
    };
    let text = if plain > PLAIN_DIGITS {
        let (first, others) = significant.split_at(1);
        let dot = if others.is_empty() { "" } else { "." };
        format!("{sign}{first}{dot}{others}e{}", point - 1)
    } else if e >= 0 {
        format!(
            "{sign}{significant}{}",
            "0".repeat(usize::try_from(e).ok()?)
        )
    } else if point > 0 {
        let (whole, fraction) = significant.split_at(usize::try_from(point).ok()?);
        format!("{sign}{whole}.{fraction}")
    } else {
        format!(
            "{sign}0.{}{significant}",
            "0".repeat(usize::try_from(-point).ok()?)
        )
    };
    Some(text)
}

struct Parser<'a> {
    s: &'a [u8],
    i: usize,
}

impl Parser<'_> {
    fn err(&self, kind: ErrorKind) -> CanonicalError {
        CanonicalError {
            offset: self.i,
            kind,
        }
    }

    fn unexpected(&self) -> CanonicalError {
        match self.peek() {
            None => self.err(ErrorKind::UnexpectedEnd),
            Some(b) => self.err(ErrorKind::UnexpectedByte(b)),
        }
    }

    fn peek(&self) -> Option<u8> {
        self.s.get(self.i).copied()
    }

    fn ws(&mut self) {
        while let Some(b' ' | b'\t' | b'\n' | b'\r') = self.peek() {
            self.i += 1;
        }
    }

    fn expect(&mut self, byte: u8) -> Result<(), CanonicalError> {
        if self.peek() == Some(byte) {
            self.i += 1;
            Ok(())
        } else {
            Err(self.unexpected())
        }
    }

    fn value(&mut self, depth: usize) -> Result<Json, CanonicalError> {
        if depth >= MAX_DEPTH {
            return Err(self.err(ErrorKind::TooDeep));
        }
        match self.peek() {
            Some(b'{') => self.object(depth),
            Some(b'[') => self.array(depth),
            Some(b'"') => self.string().map(Json::String),
            Some(b't') => self.literal("true", Json::Bool(true)),
            Some(b'f') => self.literal("false", Json::Bool(false)),
            Some(b'n') => self.literal("null", Json::Null),
            Some(b'-' | b'0'..=b'9') => self.number(),
            _ => Err(self.unexpected()),
        }
    }

    fn literal(&mut self, word: &str, value: Json) -> Result<Json, CanonicalError> {
        if self.s[self.i..].starts_with(word.as_bytes()) {
            self.i += word.len();
            Ok(value)
        } else {
            Err(self.unexpected())
        }
    }

    fn object(&mut self, depth: usize) -> Result<Json, CanonicalError> {
        self.i += 1;
        let mut map = BTreeMap::new();
        self.ws();
        if self.peek() == Some(b'}') {
            self.i += 1;
            return Ok(Json::Object(map));
        }
        loop {
            self.ws();
            if self.peek() != Some(b'"') {
                return Err(self.unexpected());
            }
            let at = self.i;
            let key = self.string()?;
            self.ws();
            self.expect(b':')?;
            self.ws();
            let value = self.value(depth + 1)?;
            if map.contains_key(&key) {
                return Err(CanonicalError {
                    offset: at,
                    kind: ErrorKind::DuplicateKey(key),
                });
            }
            map.insert(key, value);
            self.ws();
            match self.peek() {
                Some(b',') => self.i += 1,
                Some(b'}') => {
                    self.i += 1;
                    return Ok(Json::Object(map));
                }
                _ => return Err(self.unexpected()),
            }
        }
    }

    fn array(&mut self, depth: usize) -> Result<Json, CanonicalError> {
        self.i += 1;
        let mut items = Vec::new();
        self.ws();
        if self.peek() == Some(b']') {
            self.i += 1;
            return Ok(Json::Array(items));
        }
        loop {
            self.ws();
            items.push(self.value(depth + 1)?);
            self.ws();
            match self.peek() {
                Some(b',') => self.i += 1,
                Some(b']') => {
                    self.i += 1;
                    return Ok(Json::Array(items));
                }
                _ => return Err(self.unexpected()),
            }
        }
    }

    fn string(&mut self) -> Result<String, CanonicalError> {
        self.i += 1;
        let mut out = String::new();
        loop {
            let start = self.i;
            while let Some(b) = self.peek() {
                if b == b'"' || b == b'\\' || b < 0x20 {
                    break;
                }
                self.i += 1;
            }
            // The run stops at an ASCII byte, so it ends on a character boundary.
            out.push_str(
                std::str::from_utf8(&self.s[start..self.i])
                    .map_err(|_| self.err(ErrorKind::InvalidUtf8))?,
            );
            match self.peek() {
                None => return Err(self.err(ErrorKind::UnexpectedEnd)),
                Some(b'"') => {
                    self.i += 1;
                    return Ok(out);
                }
                Some(b'\\') => {
                    self.i += 1;
                    self.escape(&mut out)?;
                }
                Some(_) => return Err(self.err(ErrorKind::ControlCharacter)),
            }
        }
    }

    fn escape(&mut self, out: &mut String) -> Result<(), CanonicalError> {
        let at = self.i - 1;
        let Some(b) = self.peek() else {
            return Err(self.err(ErrorKind::UnexpectedEnd));
        };
        self.i += 1;
        let c = match b {
            b'"' => '"',
            b'\\' => '\\',
            b'/' => '/',
            b'b' => '\u{8}',
            b'f' => '\u{c}',
            b'n' => '\n',
            b'r' => '\r',
            b't' => '\t',
            b'u' => {
                let lone = CanonicalError {
                    offset: at,
                    kind: ErrorKind::LoneSurrogate,
                };
                let high = self.hex4()?;
                let code = match high {
                    0xD800..=0xDBFF => {
                        if !self.s[self.i..].starts_with(b"\\u") {
                            return Err(lone);
                        }
                        self.i += 2;
                        let low = self.hex4()?;
                        if !(0xDC00..=0xDFFF).contains(&low) {
                            return Err(lone);
                        }
                        0x10000 + ((high - 0xD800) << 10) + (low - 0xDC00)
                    }
                    0xDC00..=0xDFFF => return Err(lone),
                    _ => high,
                };
                char::from_u32(code).ok_or(lone)?
            }
            _ => {
                return Err(CanonicalError {
                    offset: at,
                    kind: ErrorKind::InvalidEscape,
                });
            }
        };
        out.push(c);
        Ok(())
    }

    fn hex4(&mut self) -> Result<u32, CanonicalError> {
        let digits = self
            .s
            .get(self.i..self.i + 4)
            .ok_or_else(|| self.err(ErrorKind::UnexpectedEnd))?;
        let text = std::str::from_utf8(digits).map_err(|_| self.err(ErrorKind::InvalidEscape))?;
        if !text.bytes().all(|b| b.is_ascii_hexdigit()) {
            return Err(self.err(ErrorKind::InvalidEscape));
        }
        self.i += 4;
        u32::from_str_radix(text, 16).map_err(|_| self.err(ErrorKind::InvalidEscape))
    }

    fn number(&mut self) -> Result<Json, CanonicalError> {
        let start = self.i;
        while let Some(b'-' | b'+' | b'.' | b'e' | b'E' | b'0'..=b'9') = self.peek() {
            self.i += 1;
        }
        let literal = std::str::from_utf8(&self.s[start..self.i])
            .map_err(|_| self.err(ErrorKind::InvalidNumber))?;
        canonical_number(literal)
            .map(Json::Number)
            .ok_or(CanonicalError {
                offset: start,
                kind: ErrorKind::InvalidNumber,
            })
    }
}
