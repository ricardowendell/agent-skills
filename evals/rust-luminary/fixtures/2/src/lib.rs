//! Loads service configuration from a text source.

use std::fmt;
use std::io;

/// Raised when a key is missing.
#[derive(Debug)]
pub struct MissingKey(pub String);

impl fmt::Display for MissingKey {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "missing key: {}", self.0)
    }
}

impl std::error::Error for MissingKey {}

/// Reads a configuration value.
///
/// # Errors
///
/// Returns [`MissingKey`] when the source has no line for `key`.
pub fn load(source: &str, key: &str) -> Result<String, MissingKey> {
    let line = source
        .lines()
        .find(|line| line.starts_with(key))
        .ok_or_else(|| MissingKey(key.to_string()))?;
    Ok(line
        .split_once('=')
        .map(|(_, value)| value.trim().to_string())
        .unwrap_or_default())
}

/// Parses the configured port, with its own error type.
///
/// # Errors
///
/// Returns an I/O error when the key is missing or the value is not a `u16`.
pub fn port(source: &str) -> Result<u16, io::Error> {
    let raw = load(source, "port").map_err(|error| io::Error::other(error.to_string()))?;
    raw.parse::<u16>()
        .map_err(|error| io::Error::new(io::ErrorKind::InvalidData, error))
}

/// Reads the enabled flag, returning a message string instead of an error type.
///
/// # Errors
///
/// Returns the formatted message when the key is missing.
pub fn enabled(source: &str) -> Result<bool, String> {
    let raw = load(source, "enabled").map_err(|error| error.to_string())?;
    Ok(raw == "true")
}

#[cfg(test)]
mod tests {
    use super::*;

    const SOURCE: &str = "port=8080\nenabled=true\n";

    #[test]
    fn reads_the_port() {
        assert_eq!(port(SOURCE).unwrap(), 8080);
    }

    #[test]
    fn reads_the_flag() {
        assert!(enabled(SOURCE).unwrap());
    }

    #[test]
    fn reports_a_missing_key_as_a_domain_error() {
        assert!(load(SOURCE, "host").is_err());
    }
}
