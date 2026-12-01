//! Tax arithmetic.

/// Returns the tax in cents for `cents` at `basis_points`.
pub fn on(cents: u64, basis_points: u32) -> u64 {
    cents * u64::from(basis_points) / 10_000
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_fifth_of_the_amount() {
        assert_eq!(on(1500, 2000), 300);
    }
}
