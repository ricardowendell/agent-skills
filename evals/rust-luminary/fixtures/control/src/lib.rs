//! A small, well-documented inventory domain.

use std::num::NonZeroU32;

/// The transport used by the client.
///
/// The enum is `#[non_exhaustive]`, so adding a variant — as `Unix` was added
/// here in a minor release — is an additive change for every consuming crate.
#[non_exhaustive]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Transport {
    /// Plain TCP.
    Plain,
    /// TLS.
    Tls,
    /// Unix domain socket, added additively because the enum is open.
    Unix,
}

/// A validated quantity.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Quantity(NonZeroU32);

impl Quantity {
    /// Builds a quantity from a positive count.
    ///
    /// # Errors
    ///
    /// Returns [`QuantityError::Zero`] when `count` is zero.
    ///
    /// # Examples
    ///
    /// ```
    /// use fixture_control::Quantity;
    ///
    /// let quantity = Quantity::new(3).unwrap();
    /// assert_eq!(quantity.get(), 3);
    /// ```
    pub fn new(count: u32) -> Result<Self, QuantityError> {
        NonZeroU32::new(count).map(Self).ok_or(QuantityError::Zero)
    }

    /// Returns the stored count.
    pub fn get(self) -> u32 {
        self.0.get()
    }
}

/// Why a quantity could not be built.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum QuantityError {
    /// The count was zero.
    Zero,
}

impl std::fmt::Display for QuantityError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Zero => formatter.write_str("quantity must be positive"),
        }
    }
}

impl std::error::Error for QuantityError {}

/// Adds two quantities.
///
/// # Panics
///
/// Panics if the sum exceeds `u32::MAX`.
pub fn add(left: Quantity, right: Quantity) -> Quantity {
    Quantity::new(left.get() + right.get()).expect("sum of positive quantities is positive")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_zero() {
        assert_eq!(Quantity::new(0), Err(QuantityError::Zero));
    }

    #[test]
    fn adds_quantities() {
        let total = add(Quantity::new(2).unwrap(), Quantity::new(3).unwrap());
        assert_eq!(total.get(), 5);
    }
}
