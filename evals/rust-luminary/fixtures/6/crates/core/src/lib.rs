//! Domain types for the fixture workspace.

/// Formats an order id for display.
pub fn format_order(id: u64) -> String {
    format!("order-{id}")
}

/// Returns the label produced by the command line presentation layer.
pub fn cli_label(id: u64) -> String {
    fixture_cli::label(id)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_an_order() {
        assert_eq!(format_order(7), "order-7");
    }
}
