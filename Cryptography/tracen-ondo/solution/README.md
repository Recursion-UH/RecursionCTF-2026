Intended solution (see `solution/solver.py`):
1. Strip the noise from `ondo.txt` (`u` = 0, `ma`/`nma` = 1) and decode the bits into bytes.
2. The result is a second syllable stream (`do` = 0, `sun_no` = 1). Decode it again.
3. The remaining bytes are the flag XORed with an LCG keystream (see `ondo.py`) whose seed is below 2^24. Use the known prefix `RECURSION{` to brute-force the seed, then decrypt.
