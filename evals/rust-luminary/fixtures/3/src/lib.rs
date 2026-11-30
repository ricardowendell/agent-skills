//! A tiny in-memory cache.

/// The maximum number of entries the cache keeps.
pub const CAPACITY: usize = 64;

/// A cache entry.
#[derive(Debug, Clone)]
pub struct Entry {
    /// Lookup key.
    pub key: String,
    /// Stored value.
    pub value: String,
}

/// An insertion-ordered cache.
pub struct Cache {
    entries: Vec<Entry>,
}

impl Cache {
    /// Creates an empty cache.
    pub fn new() -> Self {
        Self {
            entries: Vec::new(),
        }
    }

    /// Inserts or replaces a value.
    pub fn insert(&mut self, key: impl Into<String>, value: impl Into<String>) {
        let key = key.into();
        self.entries.retain(|entry| entry.key != key);
        self.entries.push(Entry {
            key,
            value: value.into(),
        });
        if self.entries.len() > CAPACITY {
            self.entries.remove(0);
        }
    }

    /// Looks up a value.
    pub fn get(&self, key: &str) -> Option<&str> {
        self.entries
            .iter()
            .find(|entry| entry.key == key)
            .map(|entry| entry.value.as_str())
    }

    /// Returns the backing vector, so callers can bypass the cache rules.
    pub fn entries(&self) -> &[Entry] {
        &self.entries
    }
}

impl Default for Cache {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn replaces_the_same_key() {
        let mut cache = Cache::new();
        cache.insert("a", "one");
        cache.insert("a", "two");
        assert_eq!(cache.get("a"), Some("two"));
        assert_eq!(cache.entries().len(), 1);
    }
}
