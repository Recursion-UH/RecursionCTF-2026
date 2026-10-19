#include <errno.h>
#include <fcntl.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <unistd.h>

#ifdef __APPLE__
#include <mach-o/dyld.h>
#endif

#define MAGIC "PMAPACK1"
#define GAME_NAME "pma.bin"
#define ADDON_NAME "challenge.node"

enum {
    TRAILER = 24
};

static void die(const char* what)
{
    fprintf(stderr, "%s: %s\n", what, strerror(errno));
    exit(1);
}

static char* self_path(void)
{
#ifdef __APPLE__
    uint32_t size = 0;
    char* path;

    _NSGetExecutablePath(NULL, &size);
    if (size == 0) {
        return NULL;
    }

    path = (char*)malloc(size + 1);
    if (!path || _NSGetExecutablePath(path, &size) != 0) {
        return NULL;
    }

    return path;
#else
    static char path[4096];
    ssize_t n = readlink("/proc/self/exe", path, sizeof(path) - 1);

    if (n <= 0) {
        return NULL;
    }

    path[n] = 0;
    return path;
#endif
}

static uint64_t be64(const uint8_t* p)
{
    uint64_t v = 0;
    int i;

    for (i = 0; i < 8; i++) {
        v = (v << 8) | p[i];
    }

    return v;
}

static uint8_t* slurp(const char* path, size_t* len)
{
    uint8_t* buf = NULL;
    size_t cap = 0, n = 0;
    FILE* f = fopen(path, "rb");

    if (!f) {
        return NULL;
    }

    for (;;) {
        if (n == cap) {
            cap = cap ? cap * 2 : 1 << 20;
            buf = (uint8_t*)realloc(buf, cap);
            if (!buf) {
                die("Out of memory");
            }
        }

        n += fread(buf + n, 1, cap - n, f);
        if (n < cap) {
            break;
        }
    }

    fclose(f);
    *len = n;
    return buf;
}

static void spit(const char* dir, const char* name, const uint8_t* data, size_t len, mode_t mode)
{
    char path[4096];
    FILE* f;

    if (snprintf(path, sizeof(path), "%s/%s", dir, name) >= (int)sizeof(path)) {
        die("Temp path too long");
    }

    f = fopen(path, "wb");
    if (!f) {
        die("Cannot create temp file");
    }

    if (len && fwrite(data, 1, len, f) != len) {
        die("Cannot write payload");
    }

    fclose(f);
    if (chmod(path, mode) != 0) {
        die("Cannot set payload mode");
    }
}

int main(int argc, char** argv)
{
    uint8_t *self, *game, *addon;
    (void)argc;
    size_t self_len, game_len, addon_len;
    char dir[4096] = "/tmp/pma-XXXXXX";
    char game_path[4096], addon_path[4096];
    char* tmpdir;
    char* self_name = self_path();
    pid_t pid;
    int status;

    if (!self_name) {
        die("Cannot locate own executable");
    }

    self = slurp(self_name, &self_len);
    if (!self) {
        die("Cannot read own executable");
    }

    if (self_len < TRAILER || memcmp(self + self_len - 8, MAGIC, 8) != 0) {
        fprintf(stderr, "Payload missing from launcher\n");
        return 1;
    }

    game_len = (size_t)be64(self + self_len - TRAILER);
    addon_len = (size_t)be64(self + self_len - TRAILER + 8);
    if (game_len + addon_len + TRAILER > self_len) {
        fprintf(stderr, "Payload is corrupt\n");
        return 1;
    }

    game = self + self_len - TRAILER - addon_len - game_len;
    addon = game + game_len;

    tmpdir = getenv("TMPDIR");
    if (tmpdir && *tmpdir == '/') {
        size_t n = strlen(tmpdir);
        snprintf(
            dir,
            sizeof(dir),
            "%s%spma-XXXXXX",
            tmpdir,
            tmpdir[n - 1] == '/' ? "" : "/"
        );
    }

    if (!mkdtemp(dir)) {
        die("Cannot create temp dir");
    }

    spit(dir, GAME_NAME, game, game_len, 0700);
    spit(dir, ADDON_NAME, addon, addon_len, 0600);
    snprintf(game_path, sizeof(game_path), "%s/%s", dir, GAME_NAME);
    snprintf(addon_path, sizeof(addon_path), "%s/%s", dir, ADDON_NAME);

    pid = fork();
    if (pid < 0) {
        die("Cannot fork");
    }

    if (pid == 0) {
        argv[0] = game_path;
        execv(game_path, argv);
        fprintf(stderr, "Cannot start game: %s\n", strerror(errno));
        _exit(127);
    }

    while (waitpid(pid, &status, 0) < 0 && errno == EINTR) {
        // retry
    }

    unlink(game_path);
    unlink(addon_path);
    rmdir(dir);
    free(self);

    if (WIFEXITED(status)) {
        return WEXITSTATUS(status);
    }

    return 128 + WTERMSIG(status);
}
