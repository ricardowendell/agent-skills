//! A small invoicing library.

pub mod audit;
pub mod customer;
pub mod discount;
pub mod export;
pub mod import;
pub mod invoice;
pub mod ledger;
pub mod notify;
pub mod payment;
pub mod report;
pub mod settings;
pub mod tax;
pub mod validate;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_invoice_totals_its_lines() {
        let invoice = invoice::Invoice::new(vec![1000, 500]);
        assert_eq!(invoice.total(2000, 10), 1620);
    }
}
