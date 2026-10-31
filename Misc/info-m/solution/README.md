# Writeup & Solution: Info M

## Challenge Overview
- **Challenge Name:** Info M
- **Category:** Misc / OSINT / Steganography
- **Author:** misonatsu
- **Difficulty:** Medium
- **Full Flag:** `RECURSION{Ranku_Turipuru-S-Purasu_Clear!_New_Rekoodo_Makasih-Telah-Mampir_LuvThisGameAndTheCommunity}`

---

## Flag Breakdown

| Part | Source / Technique | Flag Fragment |
|---|---|---|
| **Part 1** | `bekas-peninggalan.jpg` (Exif Metadata) | `RECURSION{Ranku_` |
| **Part 2** | `bekas-peninggalan2.jpg` (Steghide + stegseek) | `Turipuru-S-Purasu_` |
| **Part 3** | Netcat Terminal Prasasti (`server.py` + what3words) | `Clear!_New_Rekoodo_` |
| **Part 4** | Instagram KoN 1 Comment Account Bio | `Makasih-Telah-Mampir_` |
| **Part 5** | Instagram KoN 2 Comment Account Username | `LuvThisGameAndTheCommunity}` |

---

## Step-by-Step Solution

### Part 1: Exif Metadata Inspection (`bekas-peninggalan.jpg`)
1. Peserta menginspeksi metadata gambar tangkapan layar pertama (`bekas-peninggalan.jpg`) menggunakan `exiftool`:
   ```bash
   exiftool -Comment bekas-peninggalan.jpg
   ```
   *Output Comment:*
   `NTIgNDUgNDMgNTUgNTIgNTMgNDkgNGYgNGUgN2IgNTIgNjEgNmUgNmIgNzUgNWY=`

2. Men-decode Base64 ke format Hex:
   `52 45 43 55 52 53 49 4f 4e 7b 52 61 6e 6b 75 5f`

3. Mengonversi Hex ke teks ASCII:
   **Fragment 1:** `RECURSION{Ranku_`

---

### Part 2: Steghide Password Cracking (`bekas-peninggalan2.jpg`)
1. Gambar kedua (`bekas-peninggalan2.jpg`) menyimpan data tersembunyi menggunakan `steghide`.
2. Peserta melakukan *dictionary attack* menggunakan `stegseek` dan *wordlist* `rockyou.txt`:
   ```bash
   stegseek bekas-peninggalan2.jpg /usr/share/wordlists/rockyou.txt
   ```
   *Found Passphrase:* `hello`

3. Membaca file hasil ekstraksi (`bekas-peninggalan2.jpg.out`):
   **Fragment 2:** `Turipuru-S-Purasu_`

---

### Part 3: What3Words & Netcat Terminal Prasasti
1. *Storyline* dan deskripsi mengarahkan peserta pada kultur antrian mesin maimai di 3 mall Makassar:
   - **M** (Mall Ratu Indah) &rarr; Koordinat what3words: `bergegas.tanjung.sisipan`
   - **T** (Trans Studio Mall Makassar) &rarr; Koordinat what3words: `bersorak.gepeng.kompresor`
   - **N** (Nipah Mall) &rarr; Koordinat what3words: `bikin.menerima.berguna`

`note: tinggal cari mall-nya berdasarkan nama di kolom pencarian what3words :)`

2. Peserta menghubungkan terminal ke *service* Netcat:
   ```bash
   nc <IP_SERVER> 1337
   ```

3. Memasukkan masing-masing kombinasi 3 kata di setiap babak prasasti. Setelah ketiga gulungan terjawab dengan benar, sistem mencetak kepingan flag ketiga:
   **Fragment 3:** `Clear!_New_Rekoodo_`

---

### Part 4: Instagram OSINT (KoN 1)
1. Peserta mengikuti petunjuk penutup dari terminal prasasti untuk mencari akun Instagram komunitas maimai Makassar (`nainai.mks`).
2. Membuka postingan dokumentasi **King of Performai 1 (KoN 1)**.
3. Mencari akun panitia yang meninggalkan komentar di postingan tersebut, lalu membuka profil akunnya untuk melihat **Bio**:
   **Fragment 4:** `Makasih-Telah-Mampir_`

---

### Part 5: Instagram OSINT (KoN 2)
1. Peserta menuju ke postingan dokumentasi **King of Performai 2 (KoN 2)**.
2. Mencari akun target yang telah berkomentar di postingan tersebut dan mencatat **Komentar** dari suatu akun:
   **Fragment 5:** `LuvThisGameAndTheCommunity}`

---

## Final Assembly
Menggabungkan kelima pecahan secara berurutan:
`RECURSION{Ranku_Turipuru-S-Purasu_Clear!_New_Rekoodo_Makasih-Telah-Mampir_LuvThisGameAndTheCommunity}`
