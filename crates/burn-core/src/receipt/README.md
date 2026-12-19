# Receipts and their canonical form

A receipt (ADR-025) is one chain read. It keeps the response exactly as it arrived (`raw`) and identifies it by a SHA-256 digest of a **canonical form**. Two reads of the same data share that form even when providers format the JSON differently.

## What the digest covers

The canonical form is this object, written canonically, under rules `burn-canonical/1`:

```json
{"request":{"chain":…,"finality":…,"method":…,"network":…,"params":…},"response":…,"rules":"burn-canonical/1"}
```

- `response` is the raw response with the JSON-RPC envelope's transport fields, `jsonrpc` and `id`, removed. Everything else stays, `error` included.
- `fetched_at`, the anchor and the raw formatting are left out. They describe the read, not the data.
- `request_key` is the digest of `request` alone. It identifies the read, whatever came back.
- `raw_digest` is the digest of the raw bytes. It answers a different question: are these the bytes that were stored?

## Reading JSON

Input is parsed strictly (RFC 8259). It must be UTF-8, with no byte-order mark and nothing after the value. A **duplicate key**, a **lone surrogate** escape, a raw control character in a string, or nesting deeper than 256 is rejected, never guessed at.

## Writing JSON canonically

- **No whitespace.**
- **Objects:** keys sorted by Unicode code point. Arrays keep their order.
- **Strings:** escapes are decoded, then written back with `\"`, `\\`, `\b`, `\f`, `\n`, `\r` and `\t`; any other character below U+0020 as `\u00xx` in lowercase hex. Everything else, `/` and non-ASCII included, is written as itself.
- **Numbers** are exact decimal values, never floats, so large integers are kept without loss. Every spelling of one value gives one text: `1`, `1.0`, `1e0` and `10e-1` are all `1`.
  - Zero is `0`, with no sign.
  - There are no leading zeros, and no trailing zeros after a decimal point.
  - When the plain form needs at most 100 digits, it's written plainly: `12300`, `-0.00125`, `18446744073709551617`.
  - Otherwise it's `d.ddde±n`, with one digit before the point: `1e101`, `1.5e-120`.
- `null`, `true` and `false` are written as themselves. A `null` field and a missing field are different.

## Changing the rules

A rule change is a new rules version, never an edit to `burn-canonical/1`. A stored digest always means what it meant when it was made (ADR-025, amendment 5).
