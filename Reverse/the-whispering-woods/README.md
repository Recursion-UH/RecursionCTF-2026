# The Whispering Woods

## Description

The Whispering Woods are protected by a wary spirit maiden, Sora. She speaks in an ancient tongue, her trust elusive, governed by the forest's dynamic and ever-shifting numerical truths. Decipher the arcane seed that dictates her challenges, navigate her trials of offering and dialogue, and earn the legendary 'Shield of Truth'. Only those with keen insight into the forest's randomly generated, yet deterministic, patterns will succeed.

by `MisoNatsu`

## Difficulty

Medium

## Tags

`reverse engineering`, `elf`

## Flag

`RECURSION{Sora_malu-malu_kucing_hihihi_suka_bgt_gw_kawaiiiiiii}`

## Deployment

Requirements: Docker with Docker Compose.

1. Put the real flag in `src/flag.txt` (single line, e.g. `RECURSION{...}`) and make it readable: `chmod 444 src/flag.txt`. The file is gitignored and is mounted read-only into the container, never baked into the image.
2. Start the service from `src/`: `docker compose up -d --build`. It listens on port `1337` (`nc <host> 1337`).
3. Distribute only `dist/chall` to players. `src/` and `solution/` are author-only and must not be published.
4. Before releasing, rebuild the player binary with the same toolchain as the server (`just dist`, run in `src/`), then verify it (`just test`).
