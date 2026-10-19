import struct
import sys
from pathlib import Path

MAGIC = b'PMAPACK1'
TRAILER = 24


if len(sys.argv) != 5:
    raise SystemExit('Usage: pack.py <launcher> <game> <addon> <out>')

_, launcher, game, addon, out = sys.argv

launcher, game, addon = (
    Path(launcher).read_bytes(),
    Path(game).read_bytes(),
    Path(addon).read_bytes(),
)

if launcher.endswith(MAGIC):
    raise SystemExit(f'{launcher} already carries a payload; rebuild it first')

packed = launcher + game + addon + struct.pack('>QQ', len(game), len(addon)) + MAGIC

_ = Path(out).write_bytes(packed)
Path(out).chmod(0o755)
