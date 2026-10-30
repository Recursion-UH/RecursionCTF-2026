# Mesin Kopi Khas Manhattan (Re:Wired)

## Description

Mesin kopi dari Manhattan itu ternyata kembali. Bukan karena ia berhasil kabur dari sudut ruangan, melainkan karena entitas pembuatnya diam-diam datang lagi dan membongkar isi perutnya.

Kabel-kabelnya ditarik ulang, takarannya dirombak, dan resep lama yang dulu sempat bocor kini tidak lagi berguna. Mesinnya masih berbau kopi yang sama, tapi urutan di dalamnya sudah bukan yang dulu. Konon, hanya mereka yang benar-benar membaca ulang jalur kabelnya yang akan kebagian secangkir espresso, lengkap dengan secarik kertas di bawah cangkirnya.

<<<<<<< HEAD
Fun Fact: Chall ini pernah digunakan untuk Seleksi ICCUH sebelumnya, cuman dikerja ulang agar mengikuti standar nasional wkwk

by `misonatsu`
=======
Fun Fact: Chall ini pernah digunakan untuk Seleksi ICC-UH sebelumnya, cuman dikerja ulang agar mengikuti standar nasional wkwk

by `MisoNatsu`
>>>>>>> ed4d35a435a85c5273af3c07278e2f7aab7590b9

## Difficulty

Easy

<<<<<<< HEAD
=======
## Tags

`reverse engineering`, `elf`

>>>>>>> ed4d35a435a85c5273af3c07278e2f7aab7590b9
## Flag

`RECURSION{Sepatah_Dua_Kata_Dari_Cafe_Lagi...._https://youtube.com/shorts/DSwjbYK0JD4?si=BtlDkvJ16EI6FNec}`

## Notes (for admins, do not distribute)

- Distribute ONLY the stripped binary (`mesin_kopi.exe` / `mesin_kopi`). Do not ship `mesin_kopi.c`, `gen.py`, or `solve.py`.
- Build: `gcc -O1 -s -o mesin_kopi mesin_kopi.c`
  Windows: `x86_64-w64-mingw32-gcc -O1 -s -o mesin_kopi.exe mesin_kopi.c`
- Intended path: (1) invert the chained rolling state for the 16-char recipe, (2) the second prompt's answer depends on the stage-1 input, (3) the flag key stream is seeded from a hash of both inputs.
<<<<<<< HEAD
- Secrets/flag are set in `gen.py`; rerun it to regenerate the C file.
=======
- Secrets/flag are set in `gen.py`; rerun it to regenerate the C file.

## Deployment

No need
>>>>>>> ed4d35a435a85c5273af3c07278e2f7aab7590b9
