//! Payment methods.

/// How a customer pays.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Method {
    /// Card payment.
    Card,
    /// Bank transfer.
    Transfer,
}

impl Method {
    /// Returns the fee in cents for `cents` paid this way.
    pub fn fee(self, cents: u64) -> u64 {
        match self {
            Self::Card => cents / 100,
            Self::Transfer => 0,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_transfer_is_free() {
        assert_eq!(Method::Transfer.fee(5000), 0);
    }
}
