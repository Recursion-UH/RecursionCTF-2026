#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include "spaghetti.h" 

int is_chiyono_trusted = 0;

void setup() {
    setvbuf(stdin, NULL, _IONBF, 0);
    setvbuf(stdout, NULL, _IONBF, 0);
    setvbuf(stderr, NULL, _IONBF, 0);
}

void get_secret_diary() {
    if (is_chiyono_trusted == 1337) {
        puts("\nAkses Diberikan! Chiyono percaya padamu.");

        FILE *f = fopen("flag.txt", "r");
        if (f == NULL) {
            puts("[!] Error: flag.txt tidak ditemukan di server. Hubungi panitia.");
            exit(0);
        }
        char flag[256];
        fgets(flag, sizeof(flag), f);
        printf("[+] Catatan Latihan Rahasia: %s\n", flag);
        fclose(f);
    } else {
        puts("\n[-] Akses Ditolak! Kamu belum mendapatkan kepercayaan penuh dari Chiyono.");
    }
}

char *notes[10];

void create_note() {
    puts("\n[Transcend_OS] Mengalokasikan memori...");
    for(int i = 0; i < 10; i++) {
        if(notes[i] == NULL) {
            notes[i] = malloc(32);
            puts("Masukkan isi catatan sementara:");
            read(0, notes[i], 31);
            return;
        }
    }
    puts("Memory penuh!");
}

void delete_note() {
    puts("\n[Transcend_OS] Masukkan index catatan yang ingin dihapus (0-9):");
    char idx_str[8];
    read(0, idx_str, 7);
    int idx = atoi(idx_str);
    if(idx >= 0 && idx < 10 && notes[idx] != NULL) {
        free(notes[idx]);
        notes[idx] = NULL;
        puts("Catatan berhasil dihapus dari memori.");
    }
}

void submit_feedback() {
    char feedback[128];
    puts("\n--- Sistem Feedback Chiyonotes ---");
    puts("Fitur ini ditambahkan sendiri oleh Chiyono tanpa pengawasan Transcend.");
    puts("Masukkan kritik dan saranmu:");

    read(0, feedback, 127);

    puts("\n[Sistem] Menampilkan preview feedback sebelum dikirim:");
    printf(feedback); 

    puts("\n\n[Sistem] Feedback disimpan di /dev/null.");
}

void main_menu() {
    char choice[16];
    while(1) {
        puts("\n=========================================");
        puts("      CHIYONOTES v0.9-beta by Transcend  ");
        puts("=========================================");
        puts("1. Tulis Catatan Latihan");
        puts("2. Hapus Catatan Latihan");
        puts("3. Ganti Warna Tema");
        puts("4. Ganti Jenis Font");
        puts("5. Konfigurasi Database");
        puts("77. Kirim Feedback Aplikasi");
        puts("99. Buka Catatan Rahasia (Admin Only)");
        puts("0. Keluar");
        printf("Pilihan > ");

        read(0, choice, 15);
        int opt = atoi(choice);
        
    dummy_menu_bloat(opt);
        
        if (opt == 1) create_note();
        else if (opt == 2) delete_note();
        else if (opt == 77) submit_feedback();
        else if (opt == 99) get_secret_diary();
        else if (opt == 0) exit(0);
        else puts("Fitur masih dalam tahap pengembangan oleh Transcend.");
    }
}

int main() {
    setup();
    main_menu();
    return 0;
}