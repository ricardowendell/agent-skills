//! Customer records.

/// A customer who receives invoices.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Customer {
    /// Display name.
    pub name: String,
    /// Address invoices are sent to.
    pub email: String,
}

impl Customer {
    /// Builds a customer record.
    pub fn new(name: impl Into<String>, email: impl Into<String>) -> Self {
        Self {
            name: name.into(),
            email: email.into(),
        }
    }
}
