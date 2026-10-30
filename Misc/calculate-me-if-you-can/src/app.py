import os
import math
import time
import uuid
import base64
import random
import threading
from flask import Flask, render_template, request, jsonify
from generator import generate_random_question, render_equation_image, TWISTS

app = Flask(__name__)


def load_flag():
    flag_path = os.environ.get("FLAG_FILE", os.path.join(os.path.dirname(os.path.abspath(__file__)), "flag.txt"))
    if os.path.exists(flag_path):
        with open(flag_path, "r", encoding="utf-8") as f:
            return f.read().strip()
    return os.environ.get("FLAG", "RECURSION{placeholder_flag}")


FLAG = load_flag()
# TOTAL time budget (seconds) for ALL rounds. Only "active" time counts: from the moment
# a question has been rendered until its answer arrives. Server-side render time between
# rounds is not charged to the player.
TIMEOUT_SECONDS = float(os.environ.get("TIMEOUT_SECONDS", "10.0"))
ROUNDS = max(1, int(os.environ.get("ROUNDS", "3")))
SECRET_KEY = os.environ.get("SECRET_KEY", os.urandom(32).hex())
app.config["SECRET_KEY"] = SECRET_KEY

# session_id -> {
#   "twists": [int], "round": int (1-based), "spent": float,
#   "issued_at": float, "answer": str, "kind": "int"|"hex", "busy": bool
# }
# NOTE: sessions live in process memory -> run with a single gunicorn worker.
CHALLENGE_SESSIONS = {}
SESSION_LOCK = threading.Lock()


def cleanup_stale_sessions():
    """Purges sessions idle for more than 60 seconds to prevent memory growth."""
    while True:
        time.sleep(30)
        now = time.time()
        with SESSION_LOCK:
            stale = [sid for sid, d in CHALLENGE_SESSIONS.items() if now - d["issued_at"] > 60.0]
            for sid in stale:
                del CHALLENGE_SESSIONS[sid]


threading.Thread(target=cleanup_stale_sessions, daemon=True).start()


def build_round(twist_idx):
    """Generates one round. Returns the data to store plus what is sent to the client."""
    latex, instruction, answer, kind = generate_random_question(twist_idx)
    image_bytes = render_equation_image(latex, instruction)
    b64 = base64.b64encode(image_bytes).decode("utf-8")
    return {
        "answer": answer,
        "kind": kind,
        "instruction": instruction,
        "image": f"data:image/png;base64,{b64}",
    }


def pick_twists(n):
    pool = list(range(len(TWISTS)))
    return random.sample(pool, n) if n <= len(pool) else random.choices(pool, k=n)


def check_answer(kind, expected, raw):
    """Returns (is_valid_format, is_correct)."""
    raw = str(raw).strip()
    if kind == "hex":
        cleaned = raw.lower()
        if cleaned.startswith("0x"):
            cleaned = cleaned[2:]
        return True, cleaned == expected
    try:
        val = int(raw)
    except ValueError:
        try:
            f = float(raw)
        except ValueError:
            return False, False
        if not math.isfinite(f) or not f.is_integer():
            return False, False
        val = int(f)
    return True, val == int(expected)


def drop_session(session_id):
    with SESSION_LOCK:
        CHALLENGE_SESSIONS.pop(session_id, None)


@app.route("/")
def index():
    return render_template("index.html", timeout=TIMEOUT_SECONDS, rounds=ROUNDS)


@app.route("/api/health")
def health():
    return jsonify({"status": "ok", "uptime": time.time()})


@app.route("/api/question", methods=["GET", "POST"])
def new_question():
    """Starts a new run: round 1 of ROUNDS. The shared time budget starts ticking now."""
    twists = pick_twists(ROUNDS)
    rnd = build_round(twists[0])
    session_id = str(uuid.uuid4())
    now = time.time()  # taken AFTER rendering, so render time is not charged

    with SESSION_LOCK:
        CHALLENGE_SESSIONS[session_id] = {
            "twists": twists,
            "round": 1,
            "spent": 0.0,
            "issued_at": now,
            "answer": rnd["answer"],
            "kind": rnd["kind"],
            "busy": False,
        }

    response = jsonify({
        "status": "success",
        "session_id": session_id,
        "image": rnd["image"],
        "instruction": rnd["instruction"],
        "round": 1,
        "total_rounds": ROUNDS,
        "timeout_seconds": TIMEOUT_SECONDS,
        "remaining_seconds": TIMEOUT_SECONDS,
        "created_at": now,
    })
    response.set_cookie("session_id", session_id, max_age=60, httponly=False)
    return response


@app.route("/api/submit", methods=["POST"])
def submit_answer():
    """Validates one round. Returns the next round, or the flag after the last one."""
    submit_time = time.time()
    data = request.get_json(silent=True) or request.form.to_dict()

    session_id = (
        data.get("session_id")
        or request.headers.get("X-Session-ID")
        or request.cookies.get("session_id")
    )
    raw = data.get("answer")

    if not session_id:
        return jsonify({"status": "error", "message": "Missing session_id. Start a new question first."}), 400
    if raw is None or str(raw).strip() == "":
        return jsonify({"status": "error", "message": "Answer cannot be empty."}), 400

    with SESSION_LOCK:
        sess = CHALLENGE_SESSIONS.get(session_id)
        if not sess:
            return jsonify({"status": "error", "message": "Session expired or invalid. Please generate a new question."}), 400
        if sess["busy"]:
            return jsonify({"status": "error", "message": "This submission is already being processed."}), 400
        sess["busy"] = True
        cur_round = sess["round"]
        elapsed_round = submit_time - sess["issued_at"]
        spent = sess["spent"] + elapsed_round
        expected, kind, twists = sess["answer"], sess["kind"], sess["twists"]

    # 1. Shared time budget
    if spent > TIMEOUT_SECONDS:
        drop_session(session_id)
        return jsonify({
            "status": "timeout",
            "message": (f"Time limit exceeded on round {cur_round}/{ROUNDS}! "
                        f"You used {spent:.2f}s (> {TIMEOUT_SECONDS:.1f}s total). "
                        "Manual solving is too slow - automate it!"),
            "round": cur_round,
            "elapsed_seconds": round(spent, 2),
        }), 400

    # 2. Validate the answer (any failure burns the whole run)
    valid, correct = check_answer(kind, expected, raw)
    if not valid:
        drop_session(session_id)
        return jsonify({
            "status": "error",
            "message": f"Invalid answer format: '{raw}'. Follow the instruction exactly.",
            "round": cur_round,
        }), 400
    if not correct:
        drop_session(session_id)
        return jsonify({
            "status": "error",
            "message": f"Incorrect answer on round {cur_round}/{ROUNDS}! The run has been reset.",
            "round": cur_round,
            "elapsed_seconds": round(spent, 2),
        }), 400

    # 3a. Last round cleared -> flag
    if cur_round >= ROUNDS:
        drop_session(session_id)
        return jsonify({
            "status": "success",
            "message": f"Outstanding! All {ROUNDS} rounds cleared in {spent:.2f}s!",
            "elapsed_seconds": round(spent, 2),
            "flag": FLAG,
        })

    # 3b. Issue the next round on the same session; render time is not charged
    try:
        rnd = build_round(twists[cur_round])
    except Exception:
        drop_session(session_id)
        return jsonify({"status": "error", "message": "Failed to generate the next round."}), 500
    now = time.time()
    with SESSION_LOCK:
        sess = CHALLENGE_SESSIONS.get(session_id)
        if not sess:
            return jsonify({"status": "error", "message": "Session expired or invalid. Please generate a new question."}), 400
        sess.update({
            "round": cur_round + 1,
            "spent": spent,
            "issued_at": now,
            "answer": rnd["answer"],
            "kind": rnd["kind"],
            "busy": False,
        })

    return jsonify({
        "status": "next",
        "message": f"Round {cur_round}/{ROUNDS} cleared in {elapsed_round:.2f}s.",
        "session_id": session_id,
        "image": rnd["image"],
        "instruction": rnd["instruction"],
        "round": cur_round + 1,
        "total_rounds": ROUNDS,
        "timeout_seconds": TIMEOUT_SECONDS,
        "remaining_seconds": round(max(TIMEOUT_SECONDS - spent, 0.0), 3),
        "elapsed_seconds": round(spent, 2),
    })


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=False)
