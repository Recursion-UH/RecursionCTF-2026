#!/usr/bin/env python3
# Author-side only: generates blobs.h (do NOT ship this file or the phrase to players).
PHRASE = b"SoraTheStrongestBetweenTheSpirit1137"
KEYWORDS = [b"kind", b"no harm", b"help", b"peace", b"not enemy",
            b"understand", b"friend", b"save sora"]

def enc(p):
    k, out = 0x5C, []
    for i, b in enumerate(p):
        c = b ^ k
        out.append(c)
        k = (k * 33 + c + i) & 0xFF
    return out

def arr(name, p):
    c = enc(p)
    return f"static const unsigned char {name}[{len(c)}] = {{{', '.join(f'0x{x:02x}' for x in c)}}};\n"

with open("blobs.h", "w") as f:
    f.write(arr("B_PHRASE", PHRASE))
    for i, k in enumerate(KEYWORDS):
        f.write(arr(f"B_KW{i}", k))
    f.write(f"#define NKW {len(KEYWORDS)}\n")
    f.write("static const unsigned char *const KW[NKW] = {" + ", ".join(f"B_KW{i}" for i in range(len(KEYWORDS))) + "};\n")
    f.write("static const unsigned char KWL[NKW] = {" + ", ".join(str(len(k)) for k in KEYWORDS) + "};\n")
    f.write(f"#define PHRASE_LEN {len(PHRASE)}\n")
