//! CSV export.

/// Joins rows into a CSV document.
pub fn to_csv(rows: &[Vec<String>]) -> String {
    rows.iter()
        .map(|row| row.join(","))
        .collect::<Vec<_>>()
        .join("\n")
}
