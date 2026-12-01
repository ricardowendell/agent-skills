//! CSV import.

/// Splits one CSV line into fields.
pub fn parse_line(line: &str) -> Vec<&str> {
    line.split(',').map(str::trim).collect()
}
