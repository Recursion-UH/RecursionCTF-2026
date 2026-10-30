"""Shared logic for the solvers: OCR (pix2tex) -> LaTeX -> LLM (text only) -> submit, for every round."""
import base64, io, os, re, sys, time
import numpy as np
import requests
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))


def load_env():
    path = os.path.join(HERE, ".env")
    try:
        from dotenv import load_dotenv
        load_dotenv(path)
    except ImportError:
        if os.path.exists(path):
            for line in open(path, encoding="utf-8"):
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    k, v = line.split("=", 1)
                    os.environ.setdefault(k.strip(), v.strip().strip("'\""))


def target_url():
    url = sys.argv[1] if len(sys.argv) > 1 else os.getenv("TARGET_URL", "http://localhost:5000")
    return url.rstrip("/")


SYS_PROMPT = (
    "You are a fast mathematics engine. The user gives an instruction and a LaTeX expression. "
    "Compute the value, then apply the transformation requested at the end of the instruction exactly. "
    "Be concise: at most a few short lines of working. "
    "On the very last line output exactly: ANSWER: <value>. "
    "<value> is a plain integer, or lowercase hexadecimal without 0x if hexadecimal is requested."
)


def user_prompt(instr, latex):
    return f"Instruction: {instr}\nLaTeX: {latex}"


def init_ocr():
    """Load pix2tex once, BEFORE fetching a question (loading is slow)."""
    from pix2tex.cli import LatexOCR
    print("[*] Loading OCR model (pix2tex)...")
    ocr = LatexOCR()
    warm = Image.new("RGB", (600, 120), "white")
    ImageDraw.Draw(warm).text((25, 35), r"\int_{0}^{\pi} \sin(x) dx + 42", fill="black")
    ocr(warm)
    print("[+] OCR ready")
    return ocr


def decode_image(data_url):
    return Image.open(io.BytesIO(base64.b64decode(data_url.split(",")[-1]))).convert("RGB")


def formula_crop(img, pad=16):
    """
    Drop the (1-2 line) instruction block and return only the formula.
    The biggest empty horizontal gap between ink rows separates the two parts,
    so this does not depend on a fixed ratio or on the number of instruction lines.
    """
    gray = np.array(img.convert("L"))
    ink = np.where((gray < 160).any(axis=1))[0]
    if len(ink) == 0:
        return img
    gaps = np.diff(ink)
    top = ink[0]
    if len(ink) > 1 and gaps.max() > 25:
        top = ink[gaps.argmax() + 1]
    part = gray[top:]
    cols = np.where((part < 180).any(axis=0))[0]
    w, h = img.size
    x0, x1 = max(0, cols[0] - pad), min(w, cols[-1] + pad)
    y0, y1 = max(0, top - pad), min(h, ink[-1] + pad)
    return img.crop((x0, y0, x1, y1))


def parse_answer(text):
    found = re.findall(r"ANSWER:?\s*(\S+)", text, re.IGNORECASE)
    tok = found[-1] if found else (re.findall(r"[-0-9a-fA-F]+", text) or [""])[-1]
    tok = tok.strip("`*$.,;:}{()")
    return tok.lower()


def run(ask_ai):
    """ask_ai(instruction, latex) -> raw LLM text. Loops over all rounds."""
    base = target_url()
    ocr = init_ocr()
    print(f"[*] Target: {base}")

    t_run = time.time()
    q = requests.get(f"{base}/api/question").json()
    total_rounds = q.get("total_rounds", 1)
    timeout_sec = q.get("timeout_seconds", 10.0)
    print(f"[+] {total_rounds} rounds, shared budget {timeout_sec}s")

    while True:
        t0 = time.time()
        instr = q["instruction"]
        latex = ocr(formula_crop(decode_image(q["image"])))
        t1 = time.time()
        raw = ask_ai(instr, latex)
        t2 = time.time()
        ans = parse_answer(raw)
        cur_round = q.get("round", 1)
        tot_rounds = q.get("total_rounds", total_rounds)
        print(f"\n[Round {cur_round}/{tot_rounds}] {instr}")
        print(f"  LaTeX : {latex}  (OCR {t1 - t0:.2f}s)")
        print(f"  Answer: {ans}  (AI {t2 - t1:.2f}s)")

        r = requests.post(f"{base}/api/submit", json={"session_id": q["session_id"], "answer": ans})
        data = r.json()
        if data.get("status") == "next":
            print(f"  -> {data['message']}  (used {data.get('elapsed_seconds', 0)}s, left {data.get('remaining_seconds', 0)}s)")
            q = data
            continue
        print(f"\n[+] Total wall time: {time.time() - t_run:.2f}s")
        print(r.status_code, data)
        return
