import os
import time
import uuid
import base64
import threading
from flask import Flask, render_template, request, jsonify, make_response
from generator import generate_random_question, render_equation_image

app = Flask(__name__)

def load_flag():
    flag_path = os.environ.get("FLAG_FILE", os.path.join(os.path.dirname(os.path.abspath(__file__)), "flag.txt"))
    if os.path.exists(flag_path):
        with open(flag_path, "r", encoding="utf-8") as f:
            return f.read().strip()
    return os.environ.get("FLAG", "RECURSION{placeholder_flag}")

FLAG = load_flag()
TIMEOUT_SECONDS = float(os.environ.get("TIMEOUT_SECONDS", "10.0"))
SECRET_KEY = os.environ.get("SECRET_KEY", os.urandom(32).hex())
app.config["SECRET_KEY"] = SECRET_KEY

# In-memory store for active sessions
# session_id -> { "answer": int, "created_at": float, "used": bool, "image_bytes": bytes }
CHALLENGE_SESSIONS = {}
SESSION_LOCK = threading.Lock()

def cleanup_stale_sessions():
    """Periodically purges sessions older than 60 seconds to prevent memory growth."""
    while True:
        time.sleep(30)
        now = time.time()
        with SESSION_LOCK:
            stale_keys = [
                sid for sid, data in CHALLENGE_SESSIONS.items()
                if now - data["created_at"] > 60.0
            ]
            for sid in stale_keys:
                del CHALLENGE_SESSIONS[sid]

# Run cleanup in background daemon thread
cleanup_thread = threading.Thread(target=cleanup_stale_sessions, daemon=True)
cleanup_thread.start()

@app.route("/")
def index():
    return render_template("index.html", timeout=TIMEOUT_SECONDS)

@app.route("/api/health")
def health():
    return jsonify({"status": "ok", "uptime": time.time()})

@app.route("/api/question", methods=["GET", "POST"])
def new_question():
    """
    Generates a new procedural math equation, renders it into an image,
    and starts the 10-second timer.
    """
    latex, instruction, answer = generate_random_question()
    image_bytes = render_equation_image(latex, instruction)
    b64_image = base64.b64encode(image_bytes).decode("utf-8")
    
    session_id = str(uuid.uuid4())
    now = time.time()
    
    with SESSION_LOCK:
        CHALLENGE_SESSIONS[session_id] = {
            "answer": answer,
            "created_at": now,
            "used": False
        }
        
    response = jsonify({
        "status": "success",
        "session_id": session_id,
        "image": f"data:image/png;base64,{b64_image}",
        "timeout_seconds": TIMEOUT_SECONDS,
        "created_at": now,
        "instruction": instruction
    })
    
    # Also set a session cookie for browser convenience
    response.set_cookie("session_id", session_id, max_age=60, httponly=False)
    return response

@app.route("/api/submit", methods=["POST"])
def submit_answer():
    """
    Validates user's answer and checks if it was solved within 10 seconds.
    """
    submit_time = time.time()
    
    # Support both JSON payload and form-urlencoded
    data = request.get_json(silent=True) or request.form.to_dict()
    
    session_id = (
        data.get("session_id") or 
        request.headers.get("X-Session-ID") or 
        request.cookies.get("session_id")
    )
    
    user_answer_raw = data.get("answer")
    
    if not session_id:
        return jsonify({
            "status": "error",
            "message": "Missing session_id. Start a new question first."
        }), 400
        
    if user_answer_raw is None or str(user_answer_raw).strip() == "":
        return jsonify({
            "status": "error",
            "message": "Answer cannot be empty."
        }), 400

    with SESSION_LOCK:
        sess = CHALLENGE_SESSIONS.get(session_id)
        if not sess:
            return jsonify({
                "status": "error",
                "message": "Session expired or invalid. Please generate a new question."
            }), 400
            
        if sess["used"]:
            return jsonify({
                "status": "error",
                "message": "This question has already been used. Please generate a new question."
            }), 400
            
        # Invalidate question to prevent replay attacks
        sess["used"] = True
        elapsed = submit_time - sess["created_at"]
        correct_answer = sess["answer"]

    # 1. Check timeout (10 seconds limit)
    if elapsed > TIMEOUT_SECONDS:
        return jsonify({
            "status": "timeout",
            "message": f"Time limit exceeded! You took {elapsed:.2f}s (> {TIMEOUT_SECONDS:.1f}s). Manual solving is too slow - automate with Vision AI!",
            "elapsed_seconds": round(elapsed, 2)
        }), 400

    # 2. Parse and validate the answer
    try:
        # Handle string floats e.g. "42.0" or integer "-15"
        user_val = int(round(float(str(user_answer_raw).strip())))
    except (ValueError, TypeError, OverflowError):
        return jsonify({
            "status": "error",
            "message": f"Invalid number format: '{user_answer_raw}'. Expected an integer."
        }), 400

    if user_val == correct_answer:
        return jsonify({
            "status": "success",
            "message": f"Outstanding! Solved accurately in {elapsed:.2f}s!",
            "elapsed_seconds": round(elapsed, 2),
            "flag": FLAG
        })
    else:
        return jsonify({
            "status": "error",
            "message": f"Incorrect answer! You submitted {user_val}, which does not match the equation.",
            "elapsed_seconds": round(elapsed, 2)
        }), 400

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=False)
