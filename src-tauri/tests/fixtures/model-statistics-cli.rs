use std::fs;
use std::io::Write;

fn main() {
    let args: Vec<_> = std::env::args().skip(1).collect();
    if args == ["--version"] {
        print!("{}", fs::read_to_string("version.txt").unwrap());
    } else if args == ["models", "stats", "--format", "json"] {
        fs::write("statistics-called", "fixture").unwrap();
        if std::path::Path::new("fail-statistics").exists() {
            eprintln!("fixture-private");
            std::process::exit(7);
        }
        if std::path::Path::new("invalid-utf8").exists() {
            std::io::stdout().write_all(&[0xff]).unwrap();
        } else {
            print!("{}", fs::read_to_string("statistics.json").unwrap());
        }
    } else if args.len() == 5 && args[0..2] == ["models", "resolve"]
        && args[2] == "fixture alias with spaces" && args[3..5] == ["--format", "json"] {
        fs::write("resolution-called", &args[2]).unwrap();
        if std::path::Path::new("fail-resolution").exists() {
            eprintln!("fixture-private");
            std::process::exit(7);
        }
        if std::path::Path::new("invalid-utf8").exists() {
            std::io::stdout().write_all(&[0xff]).unwrap();
        } else {
            print!("{}", fs::read_to_string("model.json").unwrap());
        }
    } else if args.len() >= 5 && args[0..2] == ["models", "compare"]
        && args[2] == "fixture alias with spaces"
        && args[args.len()-2..] == ["--format", "json"]
        && (args.len() == 5 || (args.len() == 6 && args[3] == "fixture-two")) {
        fs::write("comparison-called", args[2..args.len()-2].join("\n")).unwrap();
        if std::path::Path::new("fail-comparison").exists() {
            eprintln!("fixture-private");
            std::process::exit(7);
        }
        if std::path::Path::new("invalid-utf8").exists() {
            std::io::stdout().write_all(&[0xff]).unwrap();
        } else if std::path::Path::new("malformed-comparison").exists() {
            print!("fixture-private");
        } else if std::path::Path::new("partial-comparison").exists() {
            print!("{{\"models\":[{{\"id\":\"fixture\"}}]}}");
        } else {
            print!("{}", fs::read_to_string("comparison.json").unwrap());
        }
    } else if args == ["models", "search", "streaming", "--use-case", "coding", "--max-cost", "0.01",
        "--min-context", "4096", "--max-context", "128000", "--performance", "fast", "--format", "json", "--quiet"]
        || args == ["models", "best", "--coding", "--cost-effective", "--high-quality", "--prefer-local",
            "--require-vision", "--require-function-calling", "--exclude-providers", "fixture-provider", "--format", "json", "--quiet"] {
        let name = &args[1];
        fs::write(format!("{name}-called"), "fixture").unwrap();
        if std::path::Path::new(&format!("fail-{name}")).exists() {
            eprintln!("fixture-private");
            std::process::exit(7);
        }
        if std::path::Path::new("invalid-utf8").exists() {
            std::io::stdout().write_all(&[0xff]).unwrap();
        } else {
            print!("{}", fs::read_to_string(format!("{name}.json")).unwrap());
        }
    } else {
        eprintln!("Unexpected fixture arguments");
        std::process::exit(9);
    }
}
