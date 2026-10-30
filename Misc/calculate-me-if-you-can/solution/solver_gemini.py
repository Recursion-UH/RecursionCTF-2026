import os, sys
import solver_common as C

C.load_env()
api_key = os.environ.get("GEMINI_API_KEY")
if not api_key:
    print("[-] Error: GEMINI_API_KEY tidak ditemukan di environment atau file .env!")
    sys.exit(1)

from google import genai
from google.genai import types

client = genai.Client(api_key=api_key)
PREFERRED_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
MODELS = list(dict.fromkeys([PREFERRED_MODEL, "gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-3.8-flash"]))


def ask_ai(instr, latex):
    for m in MODELS:
        try:
            resp = client.models.generate_content(
                model=m,
                contents=C.user_prompt(instr, latex),
                config=types.GenerateContentConfig(system_instruction=C.SYS_PROMPT, temperature=0),
            )
            return (resp.text or "").strip()
        except Exception as e:
            print(f"[-] Model {m} gagal ({str(e).splitlines()[0][:80]}), mencoba model alternatif...")
    print("[-] Seluruh model AI gagal merespons!")
    sys.exit(1)


C.run(ask_ai)
