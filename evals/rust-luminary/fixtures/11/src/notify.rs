//! Outgoing notices.

/// Builds a notice addressed to `to`.
pub fn notice(to: &str, body: &str) -> String {
    format!("To: {to}\n\n{body}")
}
