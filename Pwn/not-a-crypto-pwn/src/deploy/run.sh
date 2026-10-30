#!/bin/sh
# Run the already-built QEMU and guest kernel with the test initramfs.
set -eu

./qemu-system-x86_64 \
    -L "./pc-bios" \
    -cpu host --enable-kvm \
    -m 512M \
    -kernel "./bzImage" \
    -initrd "./rootfs.cpio.gz" \
    -append "console=ttyS0,115200 rdinit=/init panic=-1 loglevel=7 nokaslr" \
    -nographic \
    -no-reboot \
    -device "ctfdev,flagfile=./flag.txt"
