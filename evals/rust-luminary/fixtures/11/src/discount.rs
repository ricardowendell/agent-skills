//! Discount arithmetic.

/// Returns the discount in cents for `percent` of `cents`.
pub fn amount(cents: u64, percent: u8) -> u64 {
    cents * u64::from(percent) / 100
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn takes_a_tenth() {
        assert_eq!(amount(1800, 10), 180);
    }
}
