#include <stdio.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <fcntl.h>
#include "blobs.h"

typedef uint64_t u64; typedef uint32_t u32; typedef uint8_t u8;

static u64 S;

static u64 nxt(void) {
    S ^= S << 21; S ^= S >> 35; S ^= S << 4;
    return S * 0xD6E8FEB86659FD93ULL;
}

static u64 fnv(const u8 *p, size_t n, u64 h) {
    for (size_t i = 0; i < n; i++) { h ^= p[i]; h *= 0x100000001b3ULL; }
    return h;
}

static void unmask(const u8 *in, u8 *out, size_t n) {
    u8 k = 0x5C;
    for (size_t i = 0; i < n; i++) {
        out[i] = in[i] ^ k;
        k = (u8)(k * 33 + in[i] + i);
    }
}

static u32 tribute(void) {
    u32 A = 2025, B = 1945, C = 1998;
    u32 D   = 3000u + (u32)(nxt() % 100000ULL);
    u32 v1  = A ^ C ^ (u32)(nxt() & 255);
    u32 v2  = B & D & (0xFFFFFFFFu - (u32)(nxt() & 255));
    u32 v3  = A % (13u + (u32)(nxt() % 7));
    u32 sh  = 11u + (u32)(nxt() % 5);
    u32 v4  = D << sh;
    u32 mu  = 1u + (u32)(nxt() % 3);
    u32 off = (u32)(nxt() % 4001);
    u32 t = v1 + v2 - v3 + v4 * mu + off;
    return t % 987654321u;
}

static int readline(char *buf, size_t n) {
    if (!fgets(buf, (int)n, stdin)) return 0;
    size_t l = strlen(buf);
    while (l && (buf[l-1] == '\n' || buf[l-1] == '\r')) buf[--l] = 0;
    return 1;
}

static int parse_u(const char *s, u64 *out) {
    char *e; if (!*s) return 0;
    *out = strtoull(s, &e, 10);
    return *e == 0;
}

int main(void) {
    char line[256];
    setvbuf(stdout, NULL, _IONBF, 0);
    alarm(120);

    u8 rnd[4]; char nonce[9];
    int fd = open("/dev/urandom", O_RDONLY);
    if (fd < 0 || read(fd, rnd, 4) != 4) return 1;
    close(fd);
    for (int i = 0; i < 4; i++) sprintf(nonce + 2 * i, "%02x", rnd[i]);

    u8 phrase[PHRASE_LEN];
    unmask(B_PHRASE, phrase, PHRASE_LEN);
    S = fnv(phrase, PHRASE_LEN, 0xcbf29ce484222325ULL);
    S = fnv((u8 *)nonce, 8, S);
    if (!S) S = 1;
    nxt(); nxt(); nxt();

    puts("=== Yōkoso, Shizukanaru Mori e - Shugosha no Shinrai === || === Welcome to the Whispering Woods ===");
    puts("--- Sutēji 1: Gen'ei no Shōheki --- || --- Stage 1: The Illusion Barrier ---");
    printf("Sora no zenchō: %s || Sora's omen: %s\n", nonce, nonce);
    puts("Gen'ei o uchiyaburi, kakusareta tsūro o akiraka ni suru tame, tadashī sūchi o sasageyo. Shingan ga tamesareru. || To break the illusion and reveal the hidden path, offer the correct numerical tribute. True insight will be tested.");
    puts("Hinto: Seirei wa mori no furuki teisū to... arata na dōteki na nagare kara michibikasareru kumotsu o motomete iru. || Hint: The spirits seek an offering derived from ancient constants AND new dynamic flows.");

    u32 want = 0; int ok = 0;
    for (int a = 1; a <= 3 && !ok; a++) {
        want = tribute();
        printf("\n--- Kumotsu no Kokoromi: %d/3 --- || --- Offering Attempt: %d/3 ---\n", a, a);
        printf("Sutēji 1 no sūchi no kumotsu o nyūryoku seyo (%d kai no chansu ga nokotte imasu) || Enter the numerical offering for Stage 1 (%d chances remaining)> ", 4 - a, 4 - a);
        if (!readline(line, sizeof line)) return 0;
        u64 v;
        if (parse_u(line, &v)) {
            if (v == want) { ok = 1; break; }
            puts("A subtle, wildly unpredictable current shifts the very ground beneath you...");
            puts("You feel a strange, disorienting pull, returning you to where you began, the way far more confusing than before.");
            puts("A faint, distorted whisper echoes: 'Insight is paramount... numerical truth from dynamic, seeded constants... decipher the arcane seed and its sequence...'");
        } else {
            puts("The spirits do not understand your offering. It must be a pure, untainted number. || The spirits do not understand your offering. It must be a pure, untainted number.");
        }
        for (int i = 0; i < 5; i++) nxt();
        puts("Gen'ei wa kienai. Mōichido tomase... moshi unmei ga yurusu nara. || The illusion persists. Try again... if fate allows.");
        sleep(1);
    }
    if (!ok) {
        puts("\nKumotsu no kokoromi ga tsukita. Mori wa anata o kobamu. Unmei o kaeru tame ni, saishuppatsu seyo. || Offering attempts exhausted. The forest rejects you. Restart to change your fate.");
        return 0;
    }

    u32 m = 3u + (u32)(nxt() % 8);
    u32 r = (u32)(nxt() % 1001);
    u32 part1 = (u32)(((u64)want * m + r) % 1000000007ULL);

    puts("\nHikari no tobira ga me no mae ni arawareta! || A shimmering portal flickers into existence before you! The air shimmers with newfound, vibrant energy!");
    puts("Seirei wa kumotsu o mitome, kakusareta tsūro ga akiraka ni natta. || The spirits accept your offering. You have revealed the hidden passage. Your profound understanding deepens.");
    puts("\n--- Sutēji 2 e ikō (Yori Fukaki Shiren) --- || --- Proceeding to Stage 2 (Deeper Trial) ---");
    puts("Saisho no shōheki wa koeta. Ima, yori keikai suru seirei ga machiukeru. Shinrai o kachitoru junbi o seyo. Henka ni taisho seyo. || The first barrier is overcome. Now, an even warier spirit awaits. Prepare to earn her trust. Adapt to changes.");
    puts("\n--- Shizukanaru Mori: Shugosha no Shinrai (Pāto 2 - Kyōka) --- || --- Whispering Woods: Guardian's Trust (Part 2 - Enhanced) ---");
    puts("Me no mae ni seirei no shōjo no yūgen'na sugata ga arawareru. Her aura feels more intense. || A faint glow coalesces before you, revealing the ethereal form of a spirit girl. Her aura feels more intense.");

    static const char *warn[4] = {
        "Tachisari nasai || Leave this place!",
        "Itta hazu yo, Tachisari nasai!! || I said, leave!!",
        "Tachisaranu nara, kōgeki suru wa! Yurusanai! || If you don't leave, I will attack! I won't forgive you!",
        "Naze mada iru no? Watashi no keikoku o mushi suru no? || Why are you still here? Ignoring my warnings?"
    };
    int fails = 0, accepted = 0;
    while (fails < 4 && !accepted) {
        printf("Seirei || Spirit: '%s'\n", warn[fails]);
        printf("Sokusa no hentō (kokoro o komete) || Your immediate response (with heart)> ");
        if (!readline(line, sizeof line)) return 0;
        for (char *p = line; *p; p++) if (*p >= 'A' && *p <= 'Z') *p += 32;
        for (int i = 0; i < NKW && !accepted; i++) {
            u8 kw[16]; unmask(KW[i], kw, KWL[i]); kw[KWL[i]] = 0;
            if (strstr(line, (char *)kw)) accepted = 1;
        }
        if (accepted) {
            u64 h = fnv((u8 *)line, strlen(line), 0xcbf29ce484222325ULL) ^ ((u64)fails << 56);
            S ^= h; if (!S) S = 1;
            nxt(); nxt();
            puts("[Seirei no tekitaitekina taido ga wazuka ni yuragi, kōki no hikari ga yadoru. Anata no kotoba ga todoita yōda.] || [The spirit's hostile stance falters slightly, a glimmer of curiosity in her light. Your words seem to have reached her.]");
        } else {
            puts("[Seirei wa kibishiku, anata o gekitai suru kamae o kuzusanai. Hikari ga tsuyomaru. Kanojo wa yori keikai shite iru.] || [The spirit remains stern, her stance unwavering. The light around her intensifies. Her guard is further up.]");
            fails++;
        }
    }
    if (!accepted) {
        puts("\nSeirei: 'Kikiirenu ka... yokarō. Usenasai! Kono mori o kegasu mono yo!' || Spirit: 'You will not listen... Very well. Begone! You who defile this forest!'");
        puts("Seirei wa maryoku no honryū o hanachi, anata o mori kara oiharatta. Itami wa yori fukai. || The spirit unleashes a surge of magical energy, expelling you from the forest. The pain is deeper this time.");
        puts("--- Charenji Pāto 2 Shippai: Mori kara Tsuihō (Tekii MAX) --- || --- Challenge Part 2 Failed: Expelled from the Woods (Hostility MAX) ---");
        return 0;
    }

    puts("\nSeirei: '...Kisama wa hoka to wa kotonaru you da. Sukoshi wa ne.' || Spirit: '...You seem different from the others. A little, at least.'");
    puts("Seirei: 'Mori no shiren o koeta akashi o miseyo. Sō sureba, shin'i o kiku koto mo kangaeyō. Tadashi, gisei wa seikaku de nakereba naranai.' || Spirit: 'Show me the proof that you have overcome the forest's trial. Then, I may consider hearing your true intentions. However, the offering must be precise.'");
    printf("Sutēji 1 de eta 'Kakusareta tsūro no akashi' no sūchi o seikaku ni nyūryoku seyo || Enter the numerical part of the 'Revealed Passage Token' obtained in Stage 1 accurately> ");
    if (!readline(line, sizeof line)) return 0;
    u64 expect = (nxt() + (u64)part1) % 1000000007ULL;
    u64 got;
    if (parse_u(line, &got) && got == expect) {
        puts("[Seirei wa anata ga sashidashita akashi o nattoku shita yōsu de unazuku. Keikai no iro ga sukoshi usureru.] || [The spirit nods, seemingly convinced by the proof you presented. The hint of caution in her eyes fades a little.]");
        puts("\n[Seirei no keikai shin ga tokare, sono hikari wa anata o yasashiku tsutsumikomu. Shinjitsu no shunkan da.] || [The spirit's wariness vanishes. Her light embraces you gently. This is the moment of truth.]");
        puts("Sora || Sora: 'Anata no kokoro no yasashi-sa, shikato uketomemashita. Hontō no yūki o mita ki ga suru wa. || I have truly felt the kindness in your heart. I feel I've seen true courage.'");
        puts("Sora || Sora: 'Watashi wa Sora. Kono mori no seirei desu. Anata no namae wa? || I am Sora. I am a spirit of this forest. What is your name?'");
        printf("Anata no namae o oshiete kudasai (reibun: Sora no Yūjin) || Please tell me your name (example: Friend of Sora)> ");
        char name[128] = {0};
        if (!readline(line, sizeof line)) return 0;
        snprintf(name, sizeof name, "%s", line);
        printf("Sora || Sora: '%s-san... anata wa... shinrai ni atai suru kata desu. || %s-san... you are... someone worthy of trust.'\n", name, name);
        puts("\n[Sora ga te o sashi noberu to, densetsu no 'Shinjitsu no Tate' ga sono te no naka ni jittaika suru. Sono kagayaki wa mae yori mo tsuyoi.] || [Sora extends her hand, and the legendary 'Shield of Truth' materializes within it. Its radiance is stronger than before.]");
        puts("Sora || Sora: 'Anata no shōjiki na kokoro ni kansha shimasu. Kono Shinjitsu no Tate o uketotte kudasai. Mori to tomo ni arimasu yōni. || I thank you for your honest heart. Please accept this Shield of Truth. May it be with the forest.'");
        char flag[128] = {0};
        FILE *f = fopen("flag.txt", "r");
        if (f) { if (fgets(flag, sizeof flag, f)) {} fclose(f); }
        printf("\n**Saishū Furagu (Kakutoku!):** || **Final Flag (Acquired!):** %s\n", flag);
        puts("\n[Sora wa, yasashii hikari o hanachi nagara, akarui egao de anata o mitsumete iru. Shinrai no kizuna ga musubareta.] || [Sora looks at you with a bright smile, her form glowing gently. A bond of trust has been formed.]");
        puts("Sora || Sora: 'Hontō ni arigatō. Anata no yōna hito ni aete, ureshii wa. Kono mori wa anata o kangei shimasu. || Thank you, truly. I'm happy to have met someone like you. This forest welcomes you.'");
    } else {
        puts("\nSeirei: 'Sono akashi wa... chigau. Mada anata o shinjiru koto wa dekinai. Itsuwari no monome...' || Spirit: 'That proof... is wrong. I cannot trust you yet. Deceiver...'");
        puts("Mori no seirei wa anata no kotoba ni fukai utagai o daki, kage to tomo ni sugata o keshita. || The forest spirit doubts your words deeply and vanishes with the shadows.");
        puts("\nCharenji Shippai. Seirei no kanzen'na shinrai o erarenakatta. Mori wa chinmoku ni shizumu. || Challenge Failed. You could not earn the spirit's complete trust. The forest sinks into silence.");
    }
    return 0;
}
