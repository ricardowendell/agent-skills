use std::cell::RefCell;
use std::fmt;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

/// Why a report could not be rendered.
#[derive(Debug)]
pub enum ReportError {
    /// The input could not be read.
    Read(io::Error),
    /// The report could not be written.
    Write(io::Error),
    /// A row did not pass validation.
    Invalid(String),
}

impl fmt::Display for ReportError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Read(error) => write!(formatter, "could not read the input: {error}"),
            Self::Write(error) => write!(formatter, "could not write the report: {error}"),
            Self::Invalid(reason) => write!(formatter, "invalid report: {reason}"),
        }
    }
}

impl std::error::Error for ReportError {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        match self {
            Self::Read(error) | Self::Write(error) => Some(error),
            Self::Invalid(_) => None,
        }
    }
}

thread_local! {
    static LAST_PAGE: RefCell<Option<(PathBuf, String)>> = const { RefCell::new(None) };
}

/// Reads `path`, validates every row and writes the report beside the input.
///
/// # Errors
///
/// Returns [`ReportError`] when the input cannot be read or written, or when a
/// row does not pass validation.
pub fn render(path: &Path) -> Result<String, ReportError> {
    let input = read(path)?;
    let rows = parse(&input);
    validate(&rows)?;
    let report = cache(path, &format(&rows));
    let output = path.with_extension("out");
    write(&output, &report)?;
    Ok(report)
}

fn cache(path: &Path, page: &str) -> String {
    LAST_PAGE.with(|slot| {
        let mut slot = slot.borrow_mut();
        let hit = slot
            .as_ref()
            .filter(|(cached_path, cached_page)| cached_path == path && cached_page == page)
            .map(|(_, cached_page)| cached_page.clone());
        if let Some(page) = hit {
            return page;
        }
        let page = page.to_string();
        *slot = Some((path.to_path_buf(), page.clone()));
        page
    })
}

fn read(path: &Path) -> Result<String, ReportError> {
    fs::read_to_string(path).map_err(ReportError::Read)
}

fn parse(input: &str) -> Vec<(String, u64)> {
    input
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .map(|line| {
            let mut fields = line.split('\t');
            let name = fields.next().unwrap_or("").trim().to_string();
            let amount = fields.next().unwrap_or("0").trim().parse().unwrap_or(0);
            (name, amount)
        })
        .collect()
}

fn validate(rows: &[(String, u64)]) -> Result<(), ReportError> {
    if rows.is_empty() {
        return Err(ReportError::Invalid("the report has no rows".to_string()));
    }
    for (name, amount) in rows {
        if name.is_empty() {
            return Err(ReportError::Invalid("a row has no name".to_string()));
        }
        if *amount == 0 {
            return Err(ReportError::Invalid(format!("row {name} has no amount")));
        }
    }
    Ok(())
}

fn format(rows: &[(String, u64)]) -> String {
    let total: u64 = rows.iter().map(|(_, amount)| amount).sum();
    let mut report = String::new();
    for (name, amount) in rows {
        report.push_str(&format!("{name}\t{amount}\n"));
    }
    report.push_str(&format!("total\t{total}\n"));
    report
}

fn write(path: &Path, report: &str) -> Result<(), ReportError> {
    fs::write(path, report).map_err(ReportError::Write)
}

#[cfg(test)]
mod tests {
    use super::*;

    const INPUT: &str = "hosting\t1200\nsupport\t800\n";

    #[test]
    fn parses_tab_separated_rows() {
        assert_eq!(
            parse(INPUT),
            vec![("hosting".to_string(), 1200), ("support".to_string(), 800)]
        );
    }

    #[test]
    fn rejects_an_empty_report() {
        assert!(matches!(validate(&[]), Err(ReportError::Invalid(_))));
    }

    #[test]
    fn formats_a_total_line() {
        let report = format(&parse(INPUT));
        assert!(report.ends_with("total\t2000\n"));
    }

    #[test]
    fn revalidates_a_changed_page() {
        let directory = std::env::temp_dir().join("fixture-report-cache");
        fs::create_dir_all(&directory).unwrap();
        let input = directory.join("input.tsv");
        fs::write(&input, "hosting\t1200\n").unwrap();
        let first = render(&input).unwrap();
        fs::write(&input, "support\t800\n").unwrap();
        let second = render(&input).unwrap();
        assert_ne!(first, second);
        assert!(second.contains("support"));
        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn renders_a_file_and_writes_the_report() {
        let directory = std::env::temp_dir().join("fixture-report-renders");
        fs::create_dir_all(&directory).unwrap();
        let input = directory.join("input.tsv");
        fs::write(&input, INPUT).unwrap();
        let report = render(&input).unwrap();
        assert_eq!(report, format(&parse(INPUT)));
        let output = directory.join("input.out");
        assert_eq!(fs::read_to_string(output).unwrap(), report);
        fs::remove_dir_all(directory).unwrap();
    }
}
