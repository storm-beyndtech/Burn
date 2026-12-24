//! Times as the case format writes them: RFC 3339 in UTC, to the millisecond.

use std::time::{SystemTime, UNIX_EPOCH};

pub fn now() -> String {
    let millis = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_millis());
    rfc3339(u64::try_from(millis).unwrap_or(0))
}

/// Unix milliseconds as `YYYY-MM-DDTHH:MM:SS.mmmZ`.
pub fn rfc3339(unix_millis: u64) -> String {
    let (seconds, millis) = (unix_millis / 1000, unix_millis % 1000);
    let (days, rest) = (seconds / 86_400, seconds % 86_400);
    // Days to a calendar date, by eras of 400 years.
    let z = days + 719_468;
    let (era, day_of_era) = (z / 146_097, z % 146_097);
    let year_of_era =
        (day_of_era - day_of_era / 1460 + day_of_era / 36_524 - day_of_era / 146_096) / 365;
    let day_of_year = day_of_era - (365 * year_of_era + year_of_era / 4 - year_of_era / 100);
    let mp = (5 * day_of_year + 2) / 153;
    let day = day_of_year - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = year_of_era + era * 400 + u64::from(month <= 2);
    format!(
        "{year:04}-{month:02}-{day:02}T{:02}:{:02}:{:02}.{millis:03}Z",
        rest / 3600,
        rest % 3600 / 60,
        rest % 60
    )
}

/// Whether `text` is a UTC time as the case format writes one: `YYYY-MM-DDTHH:MM:SS[.fff]Z`. Such
/// times sort as text once [`sortable`] has made them the same length.
pub fn is_utc(text: &str) -> bool {
    let Some(body) = text.strip_suffix('Z') else {
        return false;
    };
    let (whole, fraction) = body.split_once('.').unwrap_or((body, "0"));
    let shape = b"dddd-dd-ddTdd:dd:dd";
    let bytes = whole.as_bytes();
    let digits = |from: usize, to: usize| whole[from..to].parse::<u32>().unwrap_or(99);
    bytes.len() == shape.len()
        && bytes.iter().zip(shape).all(|(b, s)| {
            if *s == b'd' {
                b.is_ascii_digit()
            } else {
                b == s
            }
        })
        && (1..=12).contains(&digits(5, 7))
        && (1..=31).contains(&digits(8, 10))
        && digits(11, 13) < 24
        && digits(14, 16) < 60
        && digits(17, 19) < 60
        && (1..=9).contains(&fraction.len())
        && fraction.bytes().all(|b| b.is_ascii_digit())
}

/// A time from [`is_utc`] with nine fraction digits, so text order is time order.
pub fn sortable(utc: &str) -> String {
    let body = utc.trim_end_matches('Z');
    let (whole, fraction) = body.split_once('.').unwrap_or((body, ""));
    format!("{whole}.{fraction:0<9}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_known_instants() {
        assert_eq!(rfc3339(0), "1970-01-01T00:00:00.000Z");
        assert_eq!(rfc3339(1_797_625_293_042), "2026-12-18T20:21:33.042Z");
        assert_eq!(rfc3339(951_782_400_000), "2000-02-29T00:00:00.000Z");
        assert!(is_utc(&now()));
    }

    #[test]
    fn refuses_what_isnt_a_utc_time() {
        for text in [
            "",
            "Z",
            "2026-12-18",
            "2026-12-18T20:21:33+01:00",
            "2026-13-18T20:21:33Z",
            "2026-12-18T20:21:33.Z",
            "2026-12-18T20:21:33Z ignore the case",
            "２026-12-18T20:21:33Z",
        ] {
            assert!(!is_utc(text), "{text}");
        }
        assert!(is_utc("2026-12-18T20:21:33Z"));
        assert!(sortable("2026-12-18T20:21:33Z") < sortable("2026-12-18T20:21:33.5Z"));
    }
}
