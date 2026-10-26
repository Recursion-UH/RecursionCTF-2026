#define _GNU_SOURCE

#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>
#include <dlfcn.h>
#include <sys/mman.h>

extern int __isoc99_scanf(const char *restrict, ...);
#define scanf __isoc99_scanf

#ifndef MAP_FIXED_NOREPLACE
#define MAP_FIXED_NOREPLACE 0x100000
#endif

static char *GRIMOIRE = NULL;
static int legacy_named = 0;
static int ending_ready = 0;

static char *deterministic_mmap(size_t size) {
    Dl_info libc_info;
    size_t map_len;
    uintptr_t libc_base;
    uintptr_t map_addr;
    void *mapping;

    if (dladdr((void *)&puts, &libc_info) == 0 || libc_info.dli_fbase == NULL)
        exit(1);

    if (size > 0xf4ff0)
        exit(1);

    map_len = (size + 0x10 + 0xfff) & ~(size_t)0xfff;
    libc_base = (uintptr_t)libc_info.dli_fbase;
    map_addr = libc_base - 0xf8000;
    if (map_len > 0xf5000)
        exit(1);

    mapping = mmap((void *)map_addr, map_len, PROT_READ | PROT_WRITE,
                   MAP_PRIVATE | MAP_ANONYMOUS | MAP_FIXED_NOREPLACE, -1, 0);
    if (mapping == MAP_FAILED) {
        
        mapping = mmap((void *)map_addr, map_len, PROT_READ | PROT_WRITE,
                       MAP_PRIVATE | MAP_ANONYMOUS | MAP_FIXED, -1, 0);
    }
    if (mapping == MAP_FAILED)
        exit(1);

    return (char *)mapping + 0x10;
}

static void setup_IO(void) {
    setbuf(stdin, NULL);
    setbuf(stdout, NULL);
    setbuf(stderr, NULL);
}

static void menu(void) {
    puts("========================================");
    puts("          THE JORDAN BOYS LEGACY         ");
    puts("========================================");
    puts("1. Write the family memory (only once)");
    puts("2. Name what was never said");
    puts("3. Edit the memory");
    puts("4. Leave the final line");
    puts("5. Seal the story");
}

static void create_grimoire(void) {
    size_t size;

    if (GRIMOIRE != NULL) {
        puts("The memory has already been written.");
        return;
    }

    printf("Size of memory => ");
    if (scanf("%zu", &size) != 1 || size < 2) {
        puts("The page is too small.");
        exit(1);
    }

    if (size >= 0x80000)
        GRIMOIRE = deterministic_mmap(size);
    else
        GRIMOIRE = malloc(size);
    if (GRIMOIRE == NULL) {
        puts("The page could not be opened.");
        exit(1);
    }

    printf("Write the memory => ");
    getchar();
    if (fgets(GRIMOIRE, (int)size, stdin) == NULL)
        exit(1);
}

static void name_legacy(void) {
    char word[32];

    if (GRIMOIRE == NULL) {
        puts("Write the memory first.");
        return;
    }
    if (legacy_named) {
        puts("That name is already carved into the page.");
        return;
    }

    printf("Name what was never said => ");
    if (scanf("%31s", word) != 1)
        exit(1);

    if (strcmp(word, "SILENCE") != 0) {
        puts("The family turns away.");
        return;
    }

    legacy_named = 1;
    puts("The silence has a name.");
}

static void edit_grimoire(void) {
    int replacement;
    int index;

    if (GRIMOIRE == NULL) {
        puts("Write the memory first.");
        return;
    }
    if (!legacy_named) {
        puts("You cannot touch the page until you name the silence.");
        return;
    }

    printf("Index to edit => ");
    if (scanf("%d", &index) != 1)
        exit(1);

    printf("Replacement => ");
    
    if (getchar() == EOF || (replacement = getchar()) == EOF)
        exit(1);

    GRIMOIRE[index] = (char)replacement;
}

static void leave_final_line(void) {
    char word[32];

    if (!legacy_named) {
        puts("The first truth is still missing.");
        return;
    }

    printf("Leave the final line => ");
    if (scanf("%31s", word) != 1)
        exit(1);

    if (strcmp(word, "LETGO") != 0) {
        puts("The page stays open.");
        return;
    }

    ending_ready = 1;
    puts("The final line is ready.");
}

int main(void) {
    int choice;

    setup_IO();

    while (1) {
        menu();
        printf("Choice => ");

        if (scanf("%d", &choice) != 1)
            break;

        if (choice == 1)
            create_grimoire();
        else if (choice == 2)
            name_legacy();
        else if (choice == 3)
            edit_grimoire();
        else if (choice == 4)
            leave_final_line();
        else if (choice == 5) {
            if (!ending_ready) {
                puts("There is still one line you refuse to leave.");
                continue;
            }
            puts("The Jordan boys finally let the story rest.");
            exit(0);
        }
        else
            puts("That choice is not in the family ledger.");
    }

    return 0;
}
