//! Arithmetic helpers.

/// Adds two integers.
///
/// # Examples
///
/// ```
/// # use fixture_docs::add;
/// let total = add(2, 2);
/// assert_eq!(total, 4.0);
/// ```
pub fn add(left: i32, right: i32) -> i32 {
    left + right
}

/// Parses a positive integer.
///
/// The parser accepts digits only and rejects zero.
pub fn parse_positive(text: &str) -> u32 {
    let value: u32 = text.parse().expect("digits only");
    assert!(value > 0, "value must be positive");
    value
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_digits() {
        assert_eq!(parse_positive("42"), 42);
    }
}
