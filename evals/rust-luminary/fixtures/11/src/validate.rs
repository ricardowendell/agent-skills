//! Field validation.

/// Returns true when `sku` is a non-empty code of uppercase letters, digits and
/// hyphens.
pub fn sku(value: &str) -> bool {
    !value.is_empty()
        && value.chars().all(|character| {
            character.is_ascii_uppercase() || character.is_ascii_digit() || character == '-'
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_a_code() {
        assert!(sku("A-1"));
    }

    #[test]
    fn rejects_an_empty_code() {
        assert!(!sku(""));
    }
}
