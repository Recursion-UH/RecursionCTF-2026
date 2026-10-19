import hashlib
import hmac
import os
import struct

SEC = 2048
LIC_PAYLOAD_LEN = 0x18


def sha(b):
    return hashlib.sha256(b).digest()


def hm(k, m):
    return hmac.new(k, m, hashlib.sha256).digest()


def chacha20(key, nonce, data, counter=0):
    def rotl(x, n):
        return ((x << n) | (x >> (32 - n))) & 0xFFFFFFFF

    out = bytearray()
    for off in range(0, len(data), 64):
        st = [0x61707865, 0x3320646E, 0x79622D32, 0x6B206574]
        st += list(struct.unpack('<8I', key)) + [
            counter + off // 64,
            *struct.unpack('<3I', nonce),
        ]
        w = st[:]

        def qr(w, a, b, c, d):
            w[a] = (w[a] + w[b]) & 0xFFFFFFFF
            w[d] = rotl(w[d] ^ w[a], 16)
            w[c] = (w[c] + w[d]) & 0xFFFFFFFF
            w[b] = rotl(w[b] ^ w[c], 12)
            w[a] = (w[a] + w[b]) & 0xFFFFFFFF
            w[d] = rotl(w[d] ^ w[a], 8)
            w[c] = (w[c] + w[d]) & 0xFFFFFFFF
            w[b] = rotl(w[b] ^ w[c], 7)
            return w

        for _ in range(10):
            w = qr(w, 0, 4, 8, 12)
            w = qr(w, 1, 5, 9, 13)
            w = qr(w, 2, 6, 10, 14)
            w = qr(w, 3, 7, 11, 15)
            w = qr(w, 0, 5, 10, 15)
            w = qr(w, 1, 6, 11, 12)
            w = qr(w, 2, 7, 8, 13)
            w = qr(w, 3, 4, 9, 14)
        ks = struct.pack('<16I', *[(w[i] + st[i]) & 0xFFFFFFFF for i in range(16)])
        out += bytes(a ^ b for a, b in zip(data[off : off + 64], ks))
    return bytes(out)


def extract_addon(pma_bytes):
    cn_sz = int.from_bytes(pma_bytes[-16:-8], 'big')
    return pma_bytes[len(pma_bytes) - 24 - cn_sz : len(pma_bytes) - 24]


def derive_ctx(base, addon, liclen=LIC_PAYLOAD_LEN):
    K1 = sha(addon)
    ctx64 = hm(K1, b'onyx/binding')
    seed = chacha20(ctx64, b'onyx/lattice', base[428:460])
    c = seed
    for i in range(0x10000):
        c = hm(c, struct.pack('<I', i) + base[420:428] + struct.pack('<H', liclen))
    c96 = bytearray(32)
    c96[0:22] = c[0:22]
    c96[22:30] = base[420:428]
    c96[30:32] = struct.pack('<H', liclen)
    v = 0x2545F491
    out = bytearray(32)
    for i in range(32):
        t = v ^ ((v << 13) & 0xFFFFFFFF)
        v = (t ^ (t >> 17)) & 0xFFFFFFFF
        v = (v ^ ((32 * v) & 0xFFFFFFFF)) & 0xFFFFFFFF
        out[i] = ((27 * i) ^ c96[i] ^ (v & 0xFF)) & 0xFF
    return bytes(out)


def serialize_overlay(product, edition, revision, grants):
    b = bytes([1, 4]) + struct.pack('<I', product)
    b += bytes([2, 4]) + struct.pack('<I', edition)
    b += bytes([3, 4]) + struct.pack('<I', revision)
    for g in sorted(set(grants)):
        b += bytes([4, 4]) + struct.pack('<I', g)
    return b


def pak_entry0(pak):
    off = struct.unpack_from('<I', pak, 12 + 8)[0]
    size = struct.unpack_from('<I', pak, 12 + 12)[0]
    return off * SEC, size


def decrypt_pak(pak, ctx, grants):
    base_off, size = pak_entry0(pak)
    body = pak[base_off : base_off + size]
    seal = body[:16]
    product, revision, reqmask, edition = struct.unpack('<4I', seal)
    ser = serialize_overlay(product, edition, revision, grants)
    key_msg = b'veil/moonstone' + struct.pack('<I', len(ser)) + ser
    ark = bytes(a ^ b for a, b in zip(sha(key_msg), sha(ctx)))
    return chacha20(ark, body[16:28], body[28:])


def forge_license(ctx, product, edition, revision, grants):
    ser = serialize_overlay(product, edition, revision, grants)
    payload = b''
    for tag, val in [(4, g) for g in sorted(set(grants))]:
        payload += bytes([tag, 4]) + struct.pack('<I', val)
    payload += bytes([3, 4]) + struct.pack('<I', revision)
    payload += bytes([1, 4]) + struct.pack('<I', product)
    payload += bytes([2, 4]) + struct.pack('<I', edition)
    lic = (
        b'ELIC' + bytes([2]) + struct.pack('<H', len(payload)) + payload + hm(ctx, ser)
    )
    return lic


base = open('../dist/base.pak', 'rb').read()
addon = extract_addon(open('../dist/pma', 'rb').read())
dlc2 = open('../dist/dlc2.pak', 'rb').read()
liclen = LIC_PAYLOAD_LEN
lp = os.path.join('../dist/dlc1.lic')
if os.path.exists(lp):
    liclen = struct.unpack_from('<H', open(lp, 'rb').read(), 5)[0]

ctx = derive_ctx(base, addon, liclen)
print('ctx =', ctx.hex())

pt = decrypt_pak(dlc2, ctx, grants=[1])
print(pt)
