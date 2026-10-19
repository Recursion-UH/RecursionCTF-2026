import { Context, Effect, FileSystem, Layer, Option } from "effect";
import type { Pak } from "./pak.ts";
import type { Story } from "./story.ts";
import { NativeAddon } from "./assets.ts";
import { LibraryError } from "./errors.ts";
import { parse, storyFromArchive } from "./pak.ts";
import { parseStory } from "./story.ts";

const BASE_ARCHIVE = "base.pak";
const SHIPPED_GRANTS = 1;

const failure = (message: string, cause: unknown) =>
  new LibraryError({ message, tone: "bad", cause });

export class Library extends Context.Service<
  Library,
  {
    readonly list: () => Effect.Effect<readonly string[], LibraryError>;
    readonly open: (
      name: string,
    ) => Effect.Effect<{ bytes: Buffer; pak: Pak }, LibraryError>;
    readonly read: (pak: Pak) => Effect.Effect<Story, LibraryError>;
    readonly unlock: (
      bytes: Buffer,
      path: string,
    ) => Effect.Effect<Story, LibraryError>;
  }
>()("pma/tui/Library") {
  static readonly layer = Layer.effect(
    Library,
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const addon = yield* NativeAddon;

      const list = Effect.fn("Library.list")(function* () {
        const names = yield* fs
          .readDirectory(".")
          .pipe(
            Effect.mapError((cause) =>
              failure("Could not read the story folder.", cause),
            ),
          );
        return names.filter((name) => name.endsWith(".pak")).sort();
      });

      const open = Effect.fn("Library.open")(function* (name: string) {
        const raw = yield* fs
          .readFile(name)
          .pipe(
            Effect.mapError((cause) =>
              failure(`Could not read ${name}.`, cause),
            ),
          );

        const bytes = Buffer.from(raw);

        const pak = yield* parse(bytes).pipe(
          Effect.mapError((cause) =>
            failure(`Could not open this story: ${cause.message}`, cause),
          ),
        );

        if (
          Option.isSome(pak.seal) &&
          (pak.seal.value.reqMask & ~SHIPPED_GRANTS) !== 0
        ) {
          return yield* new LibraryError({
            message: `${name} is unreleased. This version cannot open it, even with a valid license.`,
            tone: "warn",
          });
        }

        return { bytes, pak };
      });

      const read = Effect.fn("Library.read")((pak: Pak) =>
        storyFromArchive(pak).pipe(
          Effect.mapError((cause) =>
            failure(`Could not open this story: ${cause.message}`, cause),
          ),
        ),
      );

      const unlock = Effect.fn("Library.unlock")(function* (
        bytes: Buffer,
        path: string,
      ) {
        const licenseBytes = yield* fs
          .readFile(path)
          .pipe(
            Effect.mapError((cause) =>
              failure(
                `Could not read license file: ${path || "no path entered"}`,
                cause,
              ),
            ),
          );

        const baseBytes = yield* fs
          .readFile(BASE_ARCHIVE)
          .pipe(
            Effect.mapError((cause) =>
              failure(
                `Could not read ${BASE_ARCHIVE}. Keep it beside your story files.`,
                cause,
              ),
            ),
          );

        const license = Buffer.from(licenseBytes);
        const base = Buffer.from(baseBytes);
        const product = yield* addon
          .content(license, base)
          .pipe(Effect.mapError((cause) => failure(cause.message, cause)));

        const pak = yield* parse(bytes).pipe(
          Effect.mapError((cause) =>
            failure(`Could not open this story: ${cause.message}`, cause),
          ),
        );

        if (Option.isSome(pak.seal) && product !== pak.seal.value.product) {
          return yield* new LibraryError({
            message: "This license belongs to a different game.",
            tone: "warn",
          });
        }

        const raw = yield* addon
          .unlock(license, base, bytes)
          .pipe(Effect.mapError((cause) => failure(cause.message, cause)));

        return yield* parseStory(raw.toString("utf8")).pipe(
          Effect.mapError((cause) =>
            failure(
              `Could not read the unlocked story: ${cause.message}`,
              cause,
            ),
          ),
        );
      });

      return Library.of({ list, open, read, unlock });
    }),
  );
}
