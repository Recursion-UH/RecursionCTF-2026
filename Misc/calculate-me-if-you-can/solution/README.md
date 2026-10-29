# Solvers: Calculate Me If You Can

Tersedia dua solver AI vision independen untuk challenge **Calculate Me If You Can**:
1. **Gemini Solver** (`solver_gemini.py`)
2. **OpenAI Solver** (`solver_openai.py`)
3. **Default / Universal Solver** (`solver.py`)

Batas waktu pengerjaan soal adalah **10.0 detik**.
## Cara Kerja

1. Mengambil soal dari `GET /api/question` (gambar formula + instruksi).
2. Memotong gambar dan melakukan segmentasi teks/rumus untuk menghilangkan noise titik background.
3. Mengubah gambar rumus menjadi representasi LaTeX dengan model OCR lokal (`pix2tex`).
4. Mengirim LaTeX dan instruksi langsung ke model AI API (Gemini atau OpenAI) untuk diselesaikan secara analitis langkah demi langkah (`step by step`).
5. Mengambil nilai integer dari jawaban AI dan mengirimkannya ke `POST /api/submit` untuk mendapatkan flag.

Model OCR dimuat dan di-warm-up **sebelum** soal diambil dari server, sehingga waktu inisialisasi model tidak memakan batas waktu 10 detik.