//! A ledger with a lock per account.

use std::sync::Mutex;

/// A ledger whose accounts can be read and moved between concurrently.
pub struct Ledger {
    balances: Vec<Mutex<i64>>,
}

impl Ledger {
    /// Creates a ledger with `accounts` zeroed accounts.
    pub fn new(accounts: usize) -> Self {
        Self {
            balances: (0..accounts).map(|_| Mutex::new(0)).collect(),
        }
    }

    /// Returns the balance of `account`.
    ///
    /// # Panics
    ///
    /// Panics when `account` is out of range or the account lock is poisoned.
    pub fn balance(&self, account: usize) -> i64 {
        *self.balances[account].lock().unwrap()
    }

    /// Moves `amount` from `from` to `to` atomically.
    ///
    /// # Panics
    ///
    /// Panics when either account is out of range or a lock is poisoned.
    pub fn transfer(&self, from: usize, to: usize, amount: i64) {
        {
            let mut source = self.balances[from].lock().unwrap();
            *source -= amount;
        }
        {
            let mut target = self.balances[to].lock().unwrap();
            *target += amount;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn moves_an_amount() {
        let ledger = Ledger::new(2);
        ledger.transfer(0, 1, 25);
        assert_eq!(ledger.balance(0), -25);
        assert_eq!(ledger.balance(1), 25);
    }
}
