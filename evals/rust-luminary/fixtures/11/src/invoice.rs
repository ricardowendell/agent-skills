//! Invoice totals.

use crate::discount;
use crate::tax;

/// One invoice with its line amounts, in cents.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Invoice {
    /// Amounts for the invoice lines.
    pub lines: Vec<u64>,
}

impl Invoice {
    /// Builds an invoice from line amounts.
    pub fn new(lines: Vec<u64>) -> Self {
        Self { lines }
    }

    /// Returns the total after tax less any discount.
    pub fn total(&self, tax_basis_points: u32, discount_percent: u8) -> u64 {
        let subtotal: u64 = self.lines.iter().sum();
        let gross = subtotal + tax::on(subtotal, tax_basis_points);
        gross - discount::amount(gross, discount_percent)
    }
}
