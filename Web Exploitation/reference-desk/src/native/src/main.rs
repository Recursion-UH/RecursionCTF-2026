use serde::Deserialize;
use serde_json::{json, Value};
use std::io::{self, Read, Write};
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Deserialize)]
struct Envelope {
    id: String,
    request: Value,
}

fn read_message<R: Read>(reader: &mut R) -> io::Result<Option<Vec<u8>>> {
    let mut length = [0_u8; 4];
    match reader.read_exact(&mut length) {
        Ok(()) => {}
        Err(error) if error.kind() == io::ErrorKind::UnexpectedEof => return Ok(None),
        Err(error) => return Err(error),
    }
    let size = u32::from_le_bytes(length) as usize;
    if size > 1024 * 1024 {
        return Err(io::Error::new(io::ErrorKind::InvalidData, "message too large"));
    }
    let mut body = vec![0; size];
    reader.read_exact(&mut body)?;
    Ok(Some(body))
}

fn write_message<W: Write>(writer: &mut W, body: &[u8]) -> io::Result<()> {
    let size = u32::try_from(body.len())
        .map_err(|_| io::Error::new(io::ErrorKind::InvalidData, "response too large"))?;
    writer.write_all(&size.to_le_bytes())?;
    writer.write_all(body)?;
    writer.flush()
}

fn handle(request: &Value, lease: &str, flag: &str) -> Value {
    match request.get("op").and_then(Value::as_str) {
        Some("catalog") => json!({
            "ok": true,
            "operations": [
                {
                    "op": "openCase",
                    "required": ["case"],
                    "description": "Open the active reviewer case."
                },
                {
                    "op": "readVerdict",
                    "required": ["lease"],
                    "description": "Read the verdict for the active review session."
                }
            ]
        }),
        Some("openCase") => {
            if request.get("case").and_then(Value::as_str) != Some("review") {
                return json!({ "ok": false, "error": "case unavailable" });
            }
            json!({ "ok": true, "lease": lease })
        }
        Some("readVerdict") => {
            if request.get("lease").and_then(Value::as_str) != Some(lease) {
                return json!({ "ok": false, "error": "invalid lease" });
            }
            json!({ "ok": true, "data": flag })
        }
        _ => json!({ "ok": false, "error": "unsupported operation" }),
    }
}

fn main() -> io::Result<()> {
    let flag = std::env::var("FLAG")
        .map_err(|_| io::Error::new(io::ErrorKind::NotFound, "FLAG is required"))?;
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    let lease = format!("lease-{:x}", stamp);

    let stdin = io::stdin();
    let stdout = io::stdout();
    let mut input = stdin.lock();
    let mut output = stdout.lock();

    while let Some(body) = read_message(&mut input)? {
        let response = match serde_json::from_slice::<Envelope>(&body) {
            Ok(envelope) => json!({
                "id": envelope.id,
                "response": handle(&envelope.request, &lease, &flag)
            }),
            Err(_) => json!({
                "id": "",
                "response": { "ok": false, "error": "invalid request" }
            }),
        };
        let encoded = serde_json::to_vec(&response)
            .map_err(|error| io::Error::new(io::ErrorKind::InvalidData, error))?;
        write_message(&mut output, &encoded)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::handle;
    use serde_json::json;

    #[test]
    fn catalog_documents_the_review_operations() {
        let response = handle(&json!({ "op": "catalog" }), "lease-ok", "RECURSION{test}");
        assert_eq!(response["ok"], true);
        assert_eq!(response["operations"][0]["op"], "openCase");
        assert_eq!(response["operations"][1]["op"], "readVerdict");
    }

    #[test]
    fn only_the_review_case_opens() {
        let opened = handle(
            &json!({ "op": "openCase", "case": "review" }),
            "lease-ok",
            "RECURSION{test}",
        );
        assert_eq!(opened["lease"], "lease-ok");

        let rejected = handle(
            &json!({ "op": "openCase", "case": "public" }),
            "lease-ok",
            "RECURSION{test}",
        );
        assert_eq!(rejected["error"], "case unavailable");
    }

    #[test]
    fn a_valid_lease_reads_the_verdict() {
        let response = handle(
            &json!({ "op": "readVerdict", "lease": "lease-ok" }),
            "lease-ok",
            "RECURSION{test}",
        );
        assert_eq!(response["data"], "RECURSION{test}");
    }

    #[test]
    fn an_invalid_lease_cannot_read_the_verdict() {
        let response = handle(
            &json!({ "op": "readVerdict", "lease": "lease-wrong" }),
            "lease-ok",
            "RECURSION{test}",
        );
        assert_eq!(response["error"], "invalid lease");
    }

    #[test]
    fn path_operations_are_not_part_of_the_archive_api() {
        let response = handle(
            &json!({ "op": "readRecord", "path": "records/private/verdict.txt" }),
            "lease-ok",
            "RECURSION{test}",
        );
        assert_eq!(response["error"], "unsupported operation");
    }
}
