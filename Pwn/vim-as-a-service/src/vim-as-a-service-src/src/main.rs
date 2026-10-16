use std::env;
use std::ffi::OsStr;
use std::fs;
use std::io::{self, BufRead, Write};
use std::os::unix::ffi::OsStrExt;
use std::path::{Path, PathBuf};
use std::process::{Command};

use uuid::Uuid;

const CMD_APPEND: &str = "call setline((line('$') == 1 && getline(1) == '') ? 1 : line('$') + 1, $VIM_CONTENT)";
const CMD_EDIT: &str = "call setline(1, map(getline(1, '$'), \
                         {_, l -> substitute(l, $VIM_SEARCH, \
                         escape($VIM_REPLACE, '\\&~'), 'g')}))";
const CMD_DELETE: &str = "call setline(1, map(getline(1, '$'), \
                           {_, l -> substitute(l, $VIM_KEYWORD, '', 'g')}))";

fn main() {
    let base = env::temp_dir().join("vim-as-a-service");

    let workspace = match create_workspace(&base) {
        Ok(w) => w,
        Err(e) => {
            eprintln!("failed to create workspace under {}: {e}", base.display());
            std::process::exit(1);
        }
    };

    let result = run_service(&workspace);

    // Always clean up this connection's private workspace.
    let _ = fs::remove_dir_all(&workspace);

    if let Err(e) = result {
        if e.kind() != io::ErrorKind::UnexpectedEof {
            eprintln!("error: {e}");
        }
    }
}

fn create_workspace(base: &Path) -> io::Result<PathBuf> {
    fs::create_dir_all(base)?;

    for _ in 0..16 {
        let dir = base.join(Uuid::new_v4().to_string());
        match fs::create_dir(&dir) {
            Ok(()) => return Ok(dir),
            Err(e) if e.kind() == io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(e),
        }
    }

    Err(io::Error::new(
        io::ErrorKind::AlreadyExists,
        "could not create a unique workspace directory",
    ))
}

fn resolve_filename(name: &str, workspace: &Path) -> Option<PathBuf> {
    let name = name.trim();

    if name.is_empty()
        || name.contains('/')
        || name.contains('\\')
        || name.contains('\0')
        || name.contains('\n')
        || name.contains('\r')
        || name.starts_with('-')
        || name.starts_with('.')
    {
        return None;
    }

    let candidate = workspace.join(name);

    Some(candidate)
}

enum Op {
    Append(Vec<u8>),
    Edit { search: Vec<u8>, replace: Vec<u8> },
    Delete(Vec<u8>),
}

impl Op {
    fn run(&self, file: &Path) -> io::Result<()> {
        match self {
            Op::Append(content) => run_vim(
                file,
                CMD_APPEND,
                &[("VIM_CONTENT", OsStr::from_bytes(content))],
            ),
            Op::Edit { search, replace } => run_vim(
                file,
                CMD_EDIT,
                &[
                    ("VIM_SEARCH", OsStr::from_bytes(search)),
                    ("VIM_REPLACE", OsStr::from_bytes(replace)),
                ],
            ),
            Op::Delete(keyword) => run_vim(
                file,
                CMD_DELETE,
                &[("VIM_KEYWORD", OsStr::from_bytes(keyword))],
            ),
        }
    }
}

fn run_vim(file: &Path, cmd: &str, env: &[(&str, &OsStr)]) -> io::Result<()> {
    let mut command = Command::new("vim");
    command
        .arg("-e")
        .arg("-c")
        .arg(cmd)
        .arg("-c")
        .arg("wq")
        .arg("--")
        .arg(file);

    for (key, value) in env {
        command.env(key, value);
    }

    let status = command.status()?;
    if !status.success() {
        return Err(io::Error::other(format!("vim exited with status {status}")));
    }
    Ok(())
}

fn read_line<R: BufRead>(input: &mut R) -> io::Result<Option<String>> {
    let mut line = String::new();
    match input.read_line(&mut line) {
        Ok(0) => Ok(None),
        Ok(_) => Ok(Some(line.trim_end_matches(['\n', '\r']).to_string())),
        Err(e) => Err(e),
    }
}

fn read_line_bytes<R: BufRead>(input: &mut R) -> io::Result<Option<Vec<u8>>> {
    let mut buf = Vec::new();
    match input.read_until(b'\n', &mut buf) {
        Ok(0) => Ok(None),
        Ok(_) => {
            if buf.last() == Some(&b'\n') {
                buf.pop();
            }
            if buf.last() == Some(&b'\r') {
                buf.pop();
            }
            Ok(Some(buf))
        }
        Err(e) => Err(e),
    }
}

fn run_service(workspace: &Path) -> io::Result<()> {
    let stdin = io::stdin();
    let mut input = stdin.lock();
    let stdout = io::stdout();
    let mut out = stdout.lock();

    writeln!(out, "=== vim as a service ===")?;
    write!(out, "filename> ")?;
    out.flush()?;
    let name = match read_line(&mut input)? {
        Some(l) => l,
        None => "example.txt".to_string(),
    };

    loop {

        let file = match resolve_filename(&name, workspace) {
            Some(f) => f,
            None => {
                writeln!(out, "invalid filename.")?;
                break;
            }
        };

        writeln!(out, "operations:")?;
        writeln!(out, "  1) append")?;
        writeln!(out, "  2) edit (search & replace)")?;
        writeln!(out, "  3) delete (remove keyword)")?;
        writeln!(out, "  4) exit")?;
        write!(out, "op> ")?;
        out.flush()?;
        let op = match read_line(&mut input)? {
            Some(l) => l,
            None => break,
        };

        let op = match op.trim() {
            "1" | "append" => {
                write!(out, "content> ")?;
                out.flush()?;
                match read_line_bytes(&mut input)? {
                    Some(content) => Op::Append(content),
                    None => break,
                }
            }
            "2" | "edit" => {
                write!(out, "search> ")?;
                out.flush()?;
                let search = match read_line_bytes(&mut input)? {
                    Some(s) => s,
                    None => break,
                };
                write!(out, "replace> ")?;
                out.flush()?;
                let replace = match read_line_bytes(&mut input)? {
                    Some(r) => r,
                    None => break,
                };
                Op::Edit { search, replace }
            }
            "3" | "delete" => {
                write!(out, "keyword> ")?;
                out.flush()?;
                match read_line_bytes(&mut input)? {
                    Some(keyword) => Op::Delete(keyword),
                    None => break,
                }
            }
            "4" | "exit" => {
                write!(out, "exiting.")?;
                out.flush()?;
                break;
            }
            _ => {
                writeln!(out, "unknown operation.")?;
                continue;
            }
        };

        if let Err(e) = op.run(&file) {
            writeln!(out, "vim failed: {e}")?;
        }

        let display = file
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_else(|| "file".to_string());

        match fs::read(&file) {
            Ok(bytes) => {
                writeln!(out, "--- {display} ---")?;
                out.write_all(&bytes)?;
                if !bytes.ends_with(b"\n") {
                    writeln!(out)?;
                }
                writeln!(out, "--- end ---")?;
            }
            Err(_) => writeln!(out, "--- {display} (empty / not created) ---")?,
        }
    }

    Ok(())
}
