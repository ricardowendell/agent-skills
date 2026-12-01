//! Arithmetic helpers.

/// Adds two integers.
///
/// # Examples
///
/// ```
/// # use fixture_docs::add;
/// let total = add(2, 2);
/// assert_eq!(total, 4);
/// ```
pub fn add(left: i32, right: i32) -> i32 {
    left + right
}

/// Parses a positive integer.
pub fn parse_positive(text: &str) -> u32 {
    let value: u32 = text.parse().expect("digits only");
    assert!(value > 0, "value must be positive");
    value
}

/// Divides one number by another.
fn divide(left: i32, right: i32) -> i32 {
    left / right
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_digits() {
        assert_eq!(parse_positive("42"), 42);
    }

    #[test]
    fn divides_two_numbers() {
        assert_eq!(divide(10, 2), 5);
    }
}
