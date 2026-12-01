//! Posted payments.

use crate::payment::Method;

/// A posted payment.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Posting {
    /// Reference the payment arrived with.
    pub reference: String,
    /// Amount in cents.
    pub cents: u64,
    /// How the payment was made.
    pub method: Method,
}

/// An ordered list of postings.
#[derive(Debug, Default)]
pub struct Ledger {
    postings: Vec<Posting>,
}

impl Ledger {
    /// Adds one posting.
    pub fn post(&mut self, posting: Posting) {
        self.postings.push(posting);
    }

    /// Returns the total of every posting in cents.
    pub fn total(&self) -> u64 {
        self.postings.iter().map(|posting| posting.cents).sum()
    }
}
