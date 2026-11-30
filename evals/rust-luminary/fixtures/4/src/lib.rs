//! Byte helpers.

/// Returns the first byte of a slice.
pub fn first_byte(bytes: &[u8]) -> u8 {
    // Nothing here states the invariant the unchecked access relies on: the
    // slice must be non-empty, and the signature does not say so.
    unsafe { *bytes.get_unchecked(0) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_first_byte() {
        assert_eq!(first_byte(b"rust"), b'r');
    }
}
