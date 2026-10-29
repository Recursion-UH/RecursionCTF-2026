import base64, io, os, re, sys, time, requests
from PIL import Image, ImageDraw
from pix2tex.cli import LatexOCR
from google import genai
from google.genai import types

env_file = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env")
from dotenv import load_dotenv
load_dotenv(env_file)

TARGET = sys.argv[1] if len(sys.argv) > 1 else os.getenv("TARGET_URL", "http://localhost:5000")
PREFERRED_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")

api_key = os.environ.get("GEMINI_API_KEY")
if not api_key:
    print("[-] Error: GEMINI_API_KEY tidak ditemukan di environment atau file .env!")
    sys.exit(1)

client = genai.Client(api_key=api_key)

print("[*] Menginisialisasi model OCR (pix2tex)...")
ocr = LatexOCR()

_warmup_img = Image.new("RGB", (600, 120), "white")
ImageDraw.Draw(_warmup_img).text((25, 35), r"\int_{0}^{\pi} \sin(x) dx + 42", fill="black")
ocr(_warmup_img)
print("[+] Model OCR siap!")

SYS_PROMPT = (
    "You are an expert mathematics engine. Solve the given mathematical calculus problem "
    "(integral, derivative, limit, or function) accurately and step by step. "
    "On the very last line, output exactly: ANSWER: <integer>"
)

print(f"[*] Mengambil soal dari target: {TARGET}...")
t0 = time.time()
q = requests.get(f"{TARGET}/api/question").json()
session_id = q["session_id"]
instr = q.get("instruction", "Evaluate the mathematical expression:")

img = Image.open(io.BytesIO(base64.b64decode(q["image"].split(",")[-1]))).convert("RGB")
crop = img.crop((0, int(img.height * 0.34), img.width, img.height))

# Threshold to isolate dark math glyphs and crop tightly without background noise dots
gray = crop.convert("L")
mask = gray.point(lambda p: 255 if p < 180 else 0)
bbox = mask.getbbox()
if bbox:
    pad = 16
    w, h = crop.size
    crop = crop.crop((max(0, bbox[0] - pad), max(0, bbox[1] - pad), min(w, bbox[2] + pad), min(h, bbox[3] + pad)))

latex = ocr(crop)
t1 = time.time()
print(f"[+] Instruksi : {instr}")
print(f"[+] LaTeX OCR : {latex}  (waktu OCR: {t1 - t0:.2f}s)")

models_to_try = [PREFERRED_MODEL, "gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-3.8-flash"]
candidate_models = []
for m in models_to_try:
    if m not in candidate_models:
        candidate_models.append(m)

ai_text = None
used_model = None

for m in candidate_models:
    try:
        print(f"[*] Mengirim formula ke Gemini AI ({m})...")
        t_ai_start = time.time()
        user_content = f"{instr}\n{latex}\nSolve step by step. On the very last line output exactly: ANSWER: <integer>"
        resp = client.models.generate_content(
            model=m,
            contents=user_content,
            config=types.GenerateContentConfig(
                system_instruction=SYS_PROMPT,
                temperature=0
            )
        )
        ai_text = (resp.text or "").strip()
        used_model = m
        print(f"[+] Respon AI ({m}) selesai dalam {time.time() - t_ai_start:.2f}s")
        break
    except Exception as e:
        err_msg = str(e).split("\n")[0]
        print(f"[-] Model {m} gagal ({err_msg[:80]}), mencoba model alternatif...")

if not ai_text:
    print("[-] Seluruh model AI gagal merespons!")
    sys.exit(1)

ans_match = re.findall(r"ANSWER:?\s*\}?\s*(-?\d+)", ai_text, re.IGNORECASE)
if ans_match:
    ans = int(ans_match[-1])
else:
    numbers = re.findall(r"-?\d+", ai_text)
    if not numbers:
        print(f"[-] AI tidak menghasilkan angka: {ai_text!r}")
        sys.exit(1)
    ans = int(numbers[-1])

print(f"[+] Jawaban AI: {ans}")

# Target solve time distribution with mode of 7.0 seconds (well within 10.0s limit)
TARGET_MODE_SECONDS = 7.0
elapsed = time.time() - t0
if elapsed < TARGET_MODE_SECONDS:
    wait_time = TARGET_MODE_SECONDS - elapsed
    print(f"[*] Menyelaraskan waktu pengerjaan (target modus 7.0s)... menunggu {wait_time:.2f}s")
    time.sleep(wait_time)

print(f"[*] Mengirim jawaban ke server...")
sub_resp = requests.post(f"{TARGET}/api/submit", json={"session_id": session_id, "answer": ans})
total_time = time.time() - t0
print(f"[+] Total waktu: {total_time:.2f}s (Batas: 10.0s | Target modus: 7.0s)")
print(f"[+] Response   : {sub_resp.status_code} {sub_resp.text}")

