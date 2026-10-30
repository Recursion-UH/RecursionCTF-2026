# Solvers: Calculate Me If You Can

Tersedia dua solver AI vision independen untuk challenge **Calculate Me If You Can**:

1. **Gemini Solver** (`solver_gemini.py`)
2. **OpenAI Solver** (`solver_openai.py`)
3. **Default / Universal Solver** (`solver.py`)

Challenge terdiri dari **3 ronde berurutan** dengan **budget waktu bersama 10.0 detik** untuk seluruh ronde. Setiap instruksi memuat _twist_ (mis. hasil dikali 7 lalu dikurangi 13, atau dalam hexadecimal) yang harus diterapkan pada hasil hitungan.

## Cara Kerja

1. Mengambil soal dari `GET /api/question` (gambar formula + instruksi).
2. Memotong gambar: blok instruksi (1-2 baris) dibuang lewat celah kosong horizontal terbesar, sisanya adalah rumus (`formula_crop` di `solver_common.py`).
3. Mengubah gambar rumus menjadi representasi LaTeX dengan model OCR lokal (`pix2tex`).
4. Mengirim LaTeX dan instruksi langsung ke model AI API (Gemini atau OpenAI) untuk diselesaikan secara analitis langkah demi langkah (`step by step`).
5. Mengambil nilai dari baris `ANSWER:` (integer, atau hex huruf kecil jika diminta) dan mengirimkannya ke `POST /api/submit`.
6. Jika respons `status: "next"`, ulangi dari langkah 2 dengan soal ronde berikutnya (`session_id` sama) sampai server mengirim flag.

Model OCR dimuat dan di-warm-up **sebelum** soal diambil dari server, sehingga waktu inisialisasi model tidak memakan budget waktu.
