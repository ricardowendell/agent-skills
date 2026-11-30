//! Invoice line totals.

/// A line on an invoice.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Line {
    /// Stock keeping unit.
    pub sku: String,
    /// Price for one unit, in cents.
    pub cents: u64,
    /// Number of units.
    pub quantity: u32,
}

/// Renders one entry per line for a receipt.
pub fn render_all(lines: Vec<Line>) -> Vec<String> {
    // The clone keeps the borrow checker quiet, but nothing reads `lines` again.
    let kept = lines.clone();
    kept.iter()
        .map(|line| format!("{} x{}", line.sku, line.quantity))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn line() -> Line {
        Line {
            sku: "A-1".into(),
            cents: 250,
            quantity: 2,
        }
    }

    #[test]
    fn renders_one_entry_per_line() {
        assert_eq!(render_all(vec![line()]), vec!["A-1 x2".to_string()]);
    }
}
