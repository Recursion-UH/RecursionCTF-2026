import sys
import time

def slow_print(text, delay=0.04):
    for char in text:
        sys.stdout.write(char)
        sys.stdout.flush()
        time.sleep(delay)
    print()

def main():
    print("="*70)
    print("                  PRASASTI PEZIARAH M, T, N")
    print("="*70)
    print("Isi bagian yang rumpang [...] dengan 3 kata kunci rahasia.")
    print("Format input: kata1.kata2.kata3 (gunakan titik, huruf kecil)\n")
    time.sleep(1)

    # --- LOKASI 1: M ---
    slow_print("[Gulungan Pertama: Bayangan di Utara]")
    slow_print("[Lokasi: Kerajaan M]")
    slow_print("Pada masa ketika piringan-piringan cahaya mulai berputar menyanyikan rhapsody")
    slow_print("masa lalu, para peziarah [...] meninggalkan tanah kelahirannya. Mereka")
    slow_print("menyusuri jalur setapak yang membelah arus lautan menuju ujung [...],")
    slow_print("mencari sebuah suaka. Di sana, di antara pilar-pilar batu yang menjulang")
    slow_print("tinggi dan keramaian duniawi, sang tetua meninggalkan sebuah [...] rahasia")
    slow_print("di dalam lembaran naskah, menyembunyikan kebenaran dari mata yang buta.")
    
    ans_m = input("\n>> Masukkan 3 kata Gulungan Pertama: ").strip().lower()
    if ans_m != "bergegas.tanjung.sisipan":
        slow_print("\n[!] Mantra tidak selaras. Teks memudar menjadi debu... Segel prasasti hancur.")
        sys.exit(0)
    
    print("-" * 70)
    time.sleep(0.5)

    # --- LOKASI 2: T ---
    slow_print("[Gulungan Kedua: Gema Besi dan Kaca]")
    slow_print("[Lokasi: Kerajaan T]")
    slow_print("Memasuki gerbang kedua, terdengar gema ribuan jiwa yang [...], merayakan")
    slow_print("kemenangan fana di bawah kubah perak. Namun, di sudut tergelap arena tersebut,")
    slow_print("terdapat artefak perunggu purba yang telah hancur [...], kehilangan bentuk")
    slow_print("aslinya seolah-olah diremukkan oleh sebuah [...] raksasa dari dunia bawah.")
    slow_print("Koin-koin persembahan mereka tak lagi berdenting, tertelan selamanya oleh")
    slow_print("mesin waktu yang tak pernah merasa kenyang.")
    
    ans_t = input("\n>> Masukkan 3 kata Gulungan Kedua: ").strip().lower()
    if ans_t != "bersorak.gepeng.kompresor":
        slow_print("\n[!] Mantra tidak selaras. Teks memudar menjadi debu... Segel prasasti hancur.")
        sys.exit(0)

    print("-" * 70)
    time.sleep(0.5)

    # --- LOKASI 3: N ---
    slow_print("[Gulungan Ketiga: Labirin Sang Arsitek]")
    slow_print("[Lokasi: Kerajaan N]")
    slow_print("Pada akhir perjalanan, saat langit mulai menggelap, sang Arsitek Agung mulai")
    slow_print("[...] sebuah tatanan yang tak terelakkan. Labirin bernapas ini memaksa")
    slow_print("setiap petarung yang tersisa untuk [...] takdir mereka yang tertulis.")
    slow_print("Mereka akhirnya menyadari bahwa tidak semua fragmen pengetahuan yang terkumpul")
    slow_print("akan langsung [...] dalam pertarungan ini. Hanya mereka yang memahami")
    slow_print("pergerakan jarum raksasa yang dapat menembus tirai ilusi sejarah ini.")
    
    ans_n = input("\n>> Masukkan 3 kata Gulungan Ketiga: ").strip().lower()
    if ans_n != "bikin.menerima.berguna":
        slow_print("\n[!] Mantra tidak selaras. Teks memudar menjadi debu... Segel prasasti hancur.")
        sys.exit(0)

    print("-" * 70)
    time.sleep(1)

    # --- ENDING / PAYOFF ---
    slow_print("\n...")
    time.sleep(1)
    slow_print("PRASASTI-NYA TELAH PULIH, FINALLY!", delay=0.08)
    time.sleep(1.5)
    
    slow_print("\n[System: Intercepting transmission... Decoding remaining fragments...]", delay=0.02)
    time.sleep(1)
    
    slow_print("\nYou're a *King*! Perjalananmu menembus labirin waktu telah terbayar.")
    slow_print("Ini adalah pecahan ketiga yang lama tenggelam: Clear!_New_Rekoodo_")
    time.sleep(1)
    
    slow_print("\nNamun pusaka ini belum utuh. Sang tetua meninggalkan sisa jejaknya di")
    slow_print("arsip visual komunitas kita. Carilah dokumentasi saksi bisu, dari dua proyek besar kami yang dilaksanakan di Kerajaan M")
    slow_print("Di antara tulisan, ada beberapa jiwa yang tertinggal, kode ini mungkin dapat membantumu")
    slow_print("111514")
    
    time.sleep(0.8)
    print("\nConnection closed by foreign host.")

if __name__ == "__main__":
    sys.stdout.reconfigure(line_buffering=True)
    try:
        main()
    except KeyboardInterrupt:
        print("\n[!] Koneksi terputus paksa.")
        sys.exit(1)
    except Exception as e:
        sys.exit(1)