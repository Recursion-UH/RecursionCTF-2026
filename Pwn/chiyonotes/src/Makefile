BIN      := chiyonotes
SRC      := chiyonotes.c
GEN      := spaghetti.h
DIST_DIR := ../dist

CFLAGS   := -no-pie -O0 -Wall

.PHONY: all gen build dist clean

all: dist

# spaghetti.h sudah ikut di-commit (biar reproducible), tapi bisa di-generate
# ulang kalau mau ganti jumlah/isi dummy case-nya.
gen:
	python3 spaghetti.py

build: $(SRC) $(GEN)
	gcc $(CFLAGS) -o $(BIN) $(SRC)

# Nyalin binary hasil build ke dist/ (yang dibagiin ke peserta / dipakai Docker)
dist: build
	cp $(BIN) $(DIST_DIR)/$(BIN)
	chmod 755 $(DIST_DIR)/$(BIN)

clean:
	rm -f $(BIN)
