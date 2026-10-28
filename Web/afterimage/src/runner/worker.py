#!/usr/bin/env python3
import json
import os
import re
import resource
import secrets
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


PORT = int(os.environ.get("PORT", "8080"))
JAIL_ROOT = Path(os.environ.get("JAIL_ROOT", "/tmp/afterimage-jail"))
JOBS_DIR = JAIL_ROOT / "work/jobs"
CHROOT = os.environ.get("CHROOT", "/usr/sbin/chroot")
MAX_BODY = 32 * 1024
MAX_OUTPUT = 768
RUNNER_TIMEOUT = 1.0
PRESETS = {"contact", "edge"}
PROFILE_HINT = '{"diagnostics":{"trace":null}}'
MAX_CONCURRENT = int(os.environ.get("MAX_CONCURRENT", "4"))

ALLOWED_EXPRESSION_CHARACTERS = frozenset("${}!?. /[]0123456789")
LOOKUP_REJECTED = "That lookup is not allowed."

JOB_SEMAPHORE = threading.BoundedSemaphore(MAX_CONCURRENT)


def log_event(event, **fields):
    record = {
        "event_id": secrets.token_hex(16),
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "component": "afterimage-runner",
        "event": event,
        **fields,
    }
    print(json.dumps(record, sort_keys=True, separators=(",", ":")), flush=True)


class TraceSyntaxError(ValueError):
    pass


class BusyError(RuntimeError):
    pass


def expression_problem(expression):
    if not isinstance(expression, str) or not 1 <= len(expression) <= 192:
        return LOOKUP_REJECTED
    if not expression.strip():
        return LOOKUP_REJECTED
    for character in expression:
        if character not in ALLOWED_EXPRESSION_CHARACTERS:
            return LOOKUP_REJECTED
    return None


def child_limits():
    resource.setrlimit(resource.RLIMIT_CPU, (1, 1))
    resource.setrlimit(resource.RLIMIT_AS, (64 * 1024 * 1024, 64 * 1024 * 1024))
    resource.setrlimit(resource.RLIMIT_FSIZE, (1024 * 1024, 1024 * 1024))
    resource.setrlimit(resource.RLIMIT_NOFILE, (32, 32))


def stop_group(process):
    try:
        os.killpg(process.pid, signal.SIGKILL)
    except ProcessLookupError:
        pass


def validate_payload(payload):
    if not isinstance(payload, dict):
        raise ValueError("A preview request is required.")
    caption = payload.get("caption")
    if not isinstance(caption, str) or not re.fullmatch(r"[A-Za-z0-9 .,'-]{1,48}", caption):
        raise ValueError("The caption is invalid.")
    preset = payload.get("preset")
    if preset not in PRESETS:
        raise ValueError("Choose one of the listed preview types.")
    expression = payload.get("expression")
    if expression is not None:
        problem = expression_problem(expression)
        if problem:
            raise TraceSyntaxError(problem)
    return caption, preset, expression


def run_lookup(expression, plates_dir):
    environment = {
        "PATH": "/bin",
        "LANG": "C",
        "LC_ALL": "C",
        "HOME": "/nonexistent",
    }
    chroot_argv = [
        CHROOT,
        "--userspec=10001:10001",
        "--groups=10001",
        str(JAIL_ROOT),
        "bash",
        "--noprofile",
        "--norc",
        "-c",
        'cd -- "$1" && exec bash --noprofile --norc -c "$2"',
        "afterimage-launcher",
        "/" + plates_dir.relative_to(JAIL_ROOT).as_posix(),
        expression,
    ]
    spawn = Path("/opt/runner/spawn.py")
    if spawn.is_file():
        argv = [sys.executable, str(spawn), *chroot_argv]
        preexec = None
    else:
        argv = chroot_argv
        preexec = child_limits

    process = subprocess.Popen(
        argv,
        cwd=plates_dir,
        env=environment,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        start_new_session=True,
        preexec_fn=preexec,
    )
    try:
        output, _ = process.communicate(timeout=RUNNER_TIMEOUT)
    except subprocess.TimeoutExpired:
        stop_group(process)
        output, _ = process.communicate(timeout=0.25)
        output += b"\n[lookup stopped at the time limit]"
    return process.returncode, output[:MAX_OUTPUT].decode("utf-8", errors="replace")


def process_proof(payload):
    try:
        caption, preset, expression = validate_payload(payload)
    except (TraceSyntaxError, ValueError) as error:
        submitted = payload.get("expression") if isinstance(payload, dict) else None
        log_event(
            "proof_rejected",
            reason=type(error).__name__,
            message=str(error)[:256],
            expression=submitted[:192] if isinstance(submitted, str) else None,
        )
        raise

    job_id = uuid.uuid4().hex[:12]
    log_event(
        "proof_started",
        job_id=job_id,
        preset=preset,
        expression=expression,
    )
    if expression is None:
        result = {
            "jobId": job_id,
            "preset": preset,
            "phase": "complete",
            "title": "Preview ready",
            "output": (
                f"Photo: {caption}\n"
                f"Style: {'standard print' if preset == 'contact' else 'with border'}\n"
                f"Settings: {PROFILE_HINT}\n"
                "Archive lookup: none."
            ),
        }
        log_event("proof_finished", job_id=job_id, preset=preset, phase="complete", exit_code=0)
        return result

    if not JOB_SEMAPHORE.acquire(timeout=0.5):
        log_event("proof_rejected", job_id=job_id, reason="busy")
        raise BusyError()

    job_root = None
    try:
        job_root = Path(tempfile.mkdtemp(prefix="afterimage-", dir=JOBS_DIR))
        job_root.chmod(0o755)
        plates_dir = job_root / "plates"
        plates_dir.mkdir(mode=0o755)
        code, output = run_lookup(expression, plates_dir)
    finally:
        if job_root is not None:
            shutil.rmtree(job_root, ignore_errors=True)
        JOB_SEMAPHORE.release()

    phase = "complete" if code == 0 else "failed"
    log_event("proof_finished", job_id=job_id, preset=preset, phase=phase, exit_code=code)
    return {
        "jobId": job_id,
        "preset": preset,
        "phase": phase,
        "title": "Preview ready" if code == 0 else "Preview stopped",
        "output": output,
    }


class Handler(BaseHTTPRequestHandler):
    def log_message(self, _format, *_args):
        return

    def send_json(self, status, value):
        encoded = json.dumps(value, separators=(",", ":")).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(encoded)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(encoded)

    def do_GET(self):
        if self.path == "/healthz":
            self.send_json(200, {"ok": True})
            return
        self.send_json(404, {"error": "not found"})

    def do_POST(self):
        if self.path != "/v1/proofs":
            self.send_json(404, {"error": "not found"})
            return
        try:
            length = int(self.headers.get("Content-Length", "-1"))
        except ValueError:
            length = -1
        if length < 0 or length > MAX_BODY:
            self.send_json(413, {"error": "request is too large"})
            return
        try:
            payload = json.loads(self.rfile.read(length))
        except json.JSONDecodeError:
            log_event("proof_rejected", reason="invalid_json")
            self.send_json(422, {"error": "request is not valid JSON"})
            return
        try:
            result = process_proof(payload)
        except TraceSyntaxError as error:
            self.send_json(422, {"error": str(error)})
            return
        except BusyError:
            self.send_json(503, {"error": "Preview service is busy. Try again shortly."})
            return
        except (ValueError, TypeError) as error:
            self.send_json(422, {"error": str(error)})
            return
        except Exception:
            log_event("proof_failed", reason="internal")
            self.send_json(500, {"error": "Preview service failed before returning a result."})
            return
        self.send_json(200, result)


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
