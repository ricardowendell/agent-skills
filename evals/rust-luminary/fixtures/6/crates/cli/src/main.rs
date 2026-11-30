//! Presentation layer for the fixture workspace.

/// Renders the label for an order.
pub fn label(id: u64) -> String {
    format!("ORDER-{id}")
}
