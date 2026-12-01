//! Workspace settings.

/// Settings loaded for an invoice run.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Settings {
    /// Currency invoices are issued in.
    pub currency: String,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            currency: "EUR".to_string(),
        }
    }
}
