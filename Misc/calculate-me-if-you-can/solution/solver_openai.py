import os, sys
import solver_common as C

C.load_env()
api_key = os.environ.get("OPENAI_API_KEY")
if not api_key:
    print("[-] Error: OPENAI_API_KEY tidak ditemukan di environment atau file .env!")
    sys.exit(1)

from openai import OpenAI

client = OpenAI(api_key=api_key)
PREFERRED_MODEL = os.getenv("OPENAI_MODEL", "gpt-5.6-luna")
MODELS = list(dict.fromkeys([PREFERRED_MODEL, "gpt-5.6-luna", "gpt-4o"]))


def ask_ai(instr, latex):
    for m in MODELS:
        try:
            res = client.chat.completions.create(
                model=m,
                messages=[
                    {"role": "system", "content": C.SYS_PROMPT},
                    {"role": "user", "content": C.user_prompt(instr, latex)},
                ],
            )
            return (res.choices[0].message.content or "").strip()
        except Exception as e:
            print(f"[-] Model {m} gagal ({str(e).splitlines()[0][:80]}), mencoba model alternatif...")
    print("[-] Seluruh model AI gagal merespons!")
    sys.exit(1)


C.run(ask_ai)
