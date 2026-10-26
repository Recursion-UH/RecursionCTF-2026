# Chiyonotes

## Description

Buku "Chiyonotes" dari Sakura Chiyono O udh penuh jadi dia bikin aplikasi catatan sendiri, di atas platform Transcend_OS. Katanya ada fitur rahasia buat liat jadwal latihan spesial...
tapi aksesnya ditolak terus. Coba cari cara buat dapetin kepercayaan penuh dari
Chiyono.

by `MisoNatsu`

## Difficulty

Easy

## Tags

`pwn` `format-string`

## Flag

`RECURSION{Ch1y0_Chiy0-Ch1yO_Chiy0no-0h_D0ki_d0ki_DOk1_d0ki_d0_k1_Ch1y0_Chiy0-Ch1yO_Chiy0no-0h_Suk1_suK1_Suki_suk1_Ch1y0n0_0h}`

## Deployment

Service jalan via Docker, expose port `1337`, dijalanin pake `socat` (satu
proses baru per koneksi).

```bash
cd dist
docker compose up --build -d
```

Peserta connect biasa pakai `nc`/`ncat`:

```bash
nc <host> 1337
```

**Catatan buat panitia:** `dist/flag.txt` isinya placeholder
(`RECURSION{test_flag}`). Ganti dulu ke
flag asli sebelum deploy ke server beneran — jangan sampai placeholder ini
ke-deploy.
