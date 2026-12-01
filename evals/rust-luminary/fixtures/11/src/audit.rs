//! Events recorded for invoice changes.

/// Appends an event to the audit trail.
pub fn record(trail: &mut Vec<String>, event: impl Into<String>) {
    trail.push(event.into());
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn appends_one_event() {
        let mut trail = Vec::new();
        record(&mut trail, "created");
        assert_eq!(trail, vec!["created".to_string()]);
    }
}
