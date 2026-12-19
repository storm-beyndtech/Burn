//! Receipt model and canonical hash (BW-05-02). The golden values were computed outside this
//! crate, from the canonical text written out by hand, so they pin the rules, not the code.

use burn_core::receipt::{
    Anchor, ChainKind, ErrorKind, Receipt, Sha256Digest, canonical_number, parse,
};

/// A synthetic read. The signature is the example address from the Solana docs, not case data.
const PARAMS: &str = r#"["4vJ9JU1bJJE96FWSJKvHsmmFADCg4gpZQff4P3bkLKi",{"encoding":"json","maxSupportedTransactionVersion":0,"commitment":"finalized"}]"#;
const RAW: &str = r#"{"jsonrpc":"2.0","result":{"slot":123456789,"blockTime":1700000000,"meta":{"err":null,"fee":5000,"postBalances":[18446744073709551617,0]}},"id":7}"#;
const CANONICAL: &str = r#"{"request":{"chain":"solana","finality":"finalized","method":"getTransaction","network":"mainnet-beta","params":["4vJ9JU1bJJE96FWSJKvHsmmFADCg4gpZQff4P3bkLKi",{"commitment":"finalized","encoding":"json","maxSupportedTransactionVersion":0}]},"response":{"result":{"blockTime":1700000000,"meta":{"err":null,"fee":5000,"postBalances":[18446744073709551617,0]},"slot":123456789}},"rules":"burn-canonical/1"}"#;
const DIGEST: &str = "04a64461cc18a638e9fa9f9c656d7f8a8d38beed5f23476932a848e592f94491";
const REQUEST_KEY: &str = "4ca5de4fda85d1d3257d8c06e9457ae43cdc7c77b7bbd48e1bdfe580cc265b04";

fn receipt(raw: &str) -> Receipt {
    Receipt {
        chain: ChainKind::Solana,
        network: "mainnet-beta".into(),
        method: "getTransaction".into(),
        params: PARAMS.into(),
        finality: "finalized".into(),
        anchor: Some(Anchor {
            number: 123_456_789,
            hash: None,
        }),
        fetched_at: "2026-12-18T12:00:00Z".into(),
        raw: raw.as_bytes().to_vec(),
    }
}

fn canon(text: &str) -> String {
    parse(text.as_bytes()).expect("valid JSON").to_canonical()
}

fn error(text: &str) -> ErrorKind {
    parse(text.as_bytes()).expect_err("rejected").kind
}

#[test]
fn golden_canonical_form_and_digests() {
    let r = receipt(RAW);
    assert_eq!(r.canonical_form().unwrap(), CANONICAL);
    assert_eq!(r.digest().unwrap().to_hex(), DIGEST);
    assert_eq!(r.request_key().unwrap().to_hex(), REQUEST_KEY);
}

#[test]
fn raw_bytes_are_kept_exactly() {
    let messy = "{ \"id\" : 99,\n  \"result\": {\"slot\":123456789, \"blockTime\":1.7e9,\"meta\":{\"fee\":5000.0,\"err\":null,\"postBalances\":[18446744073709551617,-0]}},\"jsonrpc\":\"2.0\" }";
    let r = receipt(messy);
    assert_eq!(r.raw, messy.as_bytes());
    // Another provider's formatting, transport id and number spelling: same data, same digest.
    assert_eq!(r.digest().unwrap().to_hex(), DIGEST);
    // The stored bytes differ, and the raw digest says so.
    assert_ne!(r.raw_digest(), receipt(RAW).raw_digest());
}

#[test]
fn when_and_where_it_was_read_is_not_part_of_the_digest() {
    let mut r = receipt(RAW);
    r.fetched_at = "2027-01-01T00:00:00Z".into();
    r.anchor = None;
    assert_eq!(r.digest().unwrap().to_hex(), DIGEST);
}

#[test]
fn any_change_to_the_data_or_the_request_changes_the_digest() {
    let base = receipt(RAW).digest().unwrap();
    let changed = receipt(&RAW.replace("\"fee\":5000", "\"fee\":5001"))
        .digest()
        .unwrap();
    assert_ne!(base, changed);
    let reordered = receipt(&RAW.replace("[18446744073709551617,0]", "[0,18446744073709551617]"))
        .digest()
        .unwrap();
    assert_ne!(base, reordered, "array order is kept");
    let absent = receipt(&RAW.replace("\"err\":null,", "")).digest().unwrap();
    assert_ne!(base, absent, "null and absent differ");
    let mut finality = receipt(RAW);
    finality.finality = "confirmed".into();
    assert_ne!(base, finality.digest().unwrap());
    assert_ne!(
        receipt(RAW).request_key().unwrap(),
        finality.request_key().unwrap()
    );
}

#[test]
fn errors_are_kept_in_the_normalised_response() {
    let failed =
        r#"{"jsonrpc":"2.0","error":{"code":-32009,"message":"Slot 5 was skipped"},"id":1}"#;
    let normalised = receipt(failed)
        .normalised_response()
        .unwrap()
        .to_canonical();
    assert_eq!(
        normalised,
        r#"{"error":{"code":-32009,"message":"Slot 5 was skipped"}}"#
    );
}

#[test]
fn the_request_key_ignores_the_response() {
    assert_eq!(receipt("null").request_key().unwrap().to_hex(), REQUEST_KEY);
}

#[test]
fn keys_sort_by_code_point() {
    assert_eq!(
        canon(r#"{"b":1,"a":{"d":2,"c":3},"B":0,"é":4,"z":5}"#),
        r#"{"B":0,"a":{"c":3,"d":2},"b":1,"z":5,"é":4}"#
    );
}

#[test]
fn numbers_have_one_spelling_per_value() {
    for one in ["1", "1.0", "1e0", "10e-1", "0.1e1", "1E+0", "100e-2"] {
        assert_eq!(canonical_number(one).as_deref(), Some("1"), "{one}");
    }
    for zero in ["0", "-0", "0.0", "0e10", "-0.000e-5"] {
        assert_eq!(canonical_number(zero).as_deref(), Some("0"), "{zero}");
    }
    let cases = [
        ("1.50", "1.5"),
        ("12300", "12300"),
        ("1e2", "100"),
        ("0.00012", "0.00012"),
        ("-1.25e-3", "-0.00125"),
        ("123.456", "123.456"),
        ("18446744073709551617", "18446744073709551617"),
        (
            "123456789012345678901234567890",
            "123456789012345678901234567890",
        ),
        ("1e99", &format!("1{}", "0".repeat(99))),
        ("1e100", "1e100"),
        ("15e-121", "1.5e-120"),
        ("-2.5e200", "-2.5e200"),
    ];
    for (literal, expected) in cases {
        assert_eq!(
            canonical_number(literal).as_deref(),
            Some(expected),
            "{literal}"
        );
    }
}

#[test]
fn invalid_numbers_are_rejected() {
    for bad in ["01", "1.", "-", "1e", "1e+", "--1", "1.2.3", "1e5.0", "-01"] {
        assert_eq!(canonical_number(bad), None, "{bad}");
        assert_eq!(error(bad), ErrorKind::InvalidNumber, "{bad}");
    }
    assert_eq!(canonical_number(".5"), None);
    assert!(matches!(error(".5"), ErrorKind::UnexpectedByte(b'.')));
    assert!(matches!(error("+1"), ErrorKind::UnexpectedByte(b'+')));
}

#[test]
fn strings_are_decoded_and_written_back_canonically() {
    assert_eq!(
        canon(r#""\u0041\/\n\u00e9\t\u001f""#),
        "\"A/\\né\\t\\u001f\""
    );
    assert_eq!(canon(r#""\ud83d\ude00""#), "\"\u{1F600}\"");
    assert_eq!(error(r#""\ud83d""#), ErrorKind::LoneSurrogate);
    assert_eq!(error(r#""\ude00""#), ErrorKind::LoneSurrogate);
    assert_eq!(error(r#""\ud83d\u0041""#), ErrorKind::LoneSurrogate);
    assert_eq!(error("\"a\u{1}b\""), ErrorKind::ControlCharacter);
    assert_eq!(error(r#""\x""#), ErrorKind::InvalidEscape);
}

#[test]
fn ambiguous_or_malformed_input_is_rejected() {
    assert_eq!(
        error(r#"{"a":1,"a":2}"#),
        ErrorKind::DuplicateKey("a".into())
    );
    assert_eq!(
        error(r#"{"a":\u{20}1} x"#.replace("\\u{20}", " ").as_str()),
        ErrorKind::TrailingData
    );
    assert_eq!(
        error(&format!("{}{}", "[".repeat(300), "]".repeat(300))),
        ErrorKind::TooDeep
    );
    assert!(matches!(
        error("\u{feff}{}"),
        ErrorKind::UnexpectedByte(0xef)
    ));
    assert_eq!(
        parse(&[b'"', 0xff, b'"']).expect_err("rejected").kind,
        ErrorKind::InvalidUtf8
    );
    assert_eq!(error("[1,]"), ErrorKind::UnexpectedByte(b']'));
    assert_eq!(error("{\"a\" 1}"), ErrorKind::UnexpectedByte(b'1'));
    assert_eq!(error(""), ErrorKind::UnexpectedEnd);
    assert!(matches!(error("nul"), ErrorKind::UnexpectedByte(b'n')));
}

#[test]
fn a_bad_response_is_an_error_not_a_digest() {
    assert!(
        receipt(r#"{"jsonrpc":"2.0","result":1,"result":2}"#)
            .digest()
            .is_err()
    );
    let mut bad_params = receipt(RAW);
    bad_params.params = "[".into();
    assert!(bad_params.request_key().is_err());
}

#[test]
fn digests_round_trip_through_hex() {
    let d = Sha256Digest::from_hex(DIGEST).unwrap();
    assert_eq!(d.to_hex(), DIGEST);
    assert_eq!(format!("{d:?}"), format!("sha256:{DIGEST}"));
    assert_eq!(Sha256Digest::from_hex(&DIGEST.to_uppercase()), None);
    assert_eq!(Sha256Digest::from_hex("abc"), None);
}
