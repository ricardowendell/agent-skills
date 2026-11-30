//! Public client configuration.
//!
//! The current change removed the public `timeout_ms` field and added a variant
//! to the closed `Transport` enum without a deprecated accessor, a version bump
//! or a `#[non_exhaustive]` marker.

/// The transport the client uses.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Transport {
    /// Plain TCP.
    Plain,
    /// TLS.
    Tls,
    /// Unix domain socket, added to this closed enum in the current change.
    Unix,
}

/// Options accepted by the client.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Options {
    /// Endpoint the client connects to.
    pub endpoint: String,
    /// Transport to use.
    pub transport: Transport,
    pub(crate) retries: u8,
}

impl Options {
    /// Builds options with the default retry count.
    pub fn new(endpoint: impl Into<String>, transport: Transport) -> Self {
        Self {
            endpoint: endpoint.into(),
            transport,
            retries: 2,
        }
    }

    /// Returns the retry count.
    pub fn retries(&self) -> u8 {
        self.retries
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn defaults_to_two_retries() {
        let options = Options::new("https://example.invalid", Transport::Tls);
        assert_eq!(options.retries(), 2);
    }
}
