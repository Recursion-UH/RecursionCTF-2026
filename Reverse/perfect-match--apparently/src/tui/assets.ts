import {
  Context,
  Effect,
  FileSystem,
  Layer,
  Option,
  Path,
  Predicate,
  Result,
  Schema,
} from "effect";
import { createRequire } from "node:module";
import { NativeError } from "./errors.ts";

const require = createRequire(import.meta.url);
const MAGIC = "APAKEMBD";
const TRAILER = 16;

const NativeFunction = Schema.declare<(...args: readonly unknown[]) => unknown>(
  (value): value is (...args: readonly unknown[]) => unknown =>
    Predicate.isFunction(value),
);

const Bindings = Schema.Struct({
  content: NativeFunction,
  unlock: NativeFunction,
  lastError: NativeFunction,
});

const ContentResult = Schema.Struct({
  product: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  message: Schema.String,
});

const UnlockResult = Schema.Struct({
  raw: Schema.NullOr(Schema.instanceOf(Buffer)),
  message: Schema.String,
});

export const extractAddon = (exe: Uint8Array): Option.Option<Buffer> => {
  const trailer = Buffer.from(exe).subarray(-TRAILER);
  if (
    trailer.length < TRAILER ||
    trailer.subarray(8).toString("latin1") !== MAGIC
  ) {
    return Option.none();
  }

  const len = Number(trailer.readBigUInt64BE(0));
  const base = exe.length - TRAILER - len;
  return Number.isSafeInteger(len) && len > 0 && base >= 0
    ? Option.some(Buffer.from(exe.subarray(base, base + len)))
    : Option.none();
};

const locate = Effect.fn("locate")(function* () {
  const fs = yield* FileSystem.FileSystem;
  const paths = yield* Path.Path;
  const self = yield* paths.fromFileUrl(new URL(import.meta.url));

  if (!self.startsWith("/$bunfs")) {
    const path = paths.join(
      paths.dirname(self),
      "..",
      "..",
      "dist",
      "challenge.node",
    );
    if (yield* fs.exists(path)) {
      return path;
    }

    return yield* new NativeError({ message: "Native addon not found." });
  }

  const exe = yield* fs.readFile(process.execPath);
  const addon = extractAddon(exe);

  if (Option.isSome(addon)) {
    const dir = yield* fs.makeTempDirectoryScoped({ prefix: "pma-" });
    const path = paths.join(dir, "challenge.node");
    yield* fs.writeFile(path, addon.value);
    return path;
  }

  const sibling = paths.join(paths.dirname(process.execPath), "challenge.node");
  if (yield* fs.exists(sibling)) {
    return sibling;
  }

  return yield* new NativeError({
    message: "Packaged addon not found in executable.",
  });
});

const loadBindings = Effect.fn("loadBindings")(function* () {
  const path = yield* locate();
  const addon = yield* Effect.try({
    try: (): unknown => require(path),
    catch: (cause) =>
      new NativeError({ message: "Could not load the native addon.", cause }),
  });
  return yield* Schema.decodeUnknownEffect(Bindings)(addon);
});

export class NativeAddon extends Context.Service<
  NativeAddon,
  {
    readonly content: (
      license: Buffer,
      base: Buffer,
    ) => Effect.Effect<number, NativeError>;
    readonly unlock: (
      license: Buffer,
      base: Buffer,
      archive: Buffer,
    ) => Effect.Effect<Buffer, NativeError>;
  }
>()("pma/tui/NativeAddon") {
  static readonly layer = Layer.effect(
    NativeAddon,
    Effect.gen(function* () {
      const loaded = yield* Effect.result(loadBindings());
      if (Result.isFailure(loaded)) {
        const unavailable = Effect.fail(
          new NativeError({
            message:
              "Story unlocking is unavailable. Run the packaged pma game.",
            cause: loaded.failure,
          }),
        );
        return NativeAddon.of({
          content: () => unavailable,
          unlock: () => unavailable,
        });
      }

      const addon = loaded.success;
      const content = Effect.fn("NativeAddon.content")(function* (
        license: Buffer,
        base: Buffer,
      ) {
        const raw = yield* Effect.try({
          try: () => {
            const product = addon.content(license, base);
            return { product, message: addon.lastError() };
          },
          catch: (cause) =>
            new NativeError({
              message: Predicate.isError(cause)
                ? cause.message
                : "License not accepted.",
              cause,
            }),
        });

        const result = yield* Schema.decodeUnknownEffect(ContentResult)(
          raw,
        ).pipe(
          Effect.mapError(
            (cause) =>
              new NativeError({
                message: "Native addon returned an invalid product.",
                cause,
              }),
          ),
        );

        if (!result.product) {
          return yield* new NativeError({
            message: `License not accepted: ${result.message}`,
          });
        }

        return result.product;
      });

      const unlock = Effect.fn("NativeAddon.unlock")(function* (
        license: Buffer,
        base: Buffer,
        archive: Buffer,
      ) {
        const raw = yield* Effect.try({
          try: () => {
            const raw = addon.unlock(license, base, archive);
            return { raw, message: addon.lastError() };
          },
          catch: (cause) =>
            new NativeError({
              message: Predicate.isError(cause)
                ? cause.message
                : "Story could not be unlocked.",
              cause,
            }),
        });

        const result = yield* Schema.decodeUnknownEffect(UnlockResult)(
          raw,
        ).pipe(
          Effect.mapError(
            (cause) =>
              new NativeError({
                message: "Native addon returned invalid story bytes.",
                cause,
              }),
          ),
        );

        if (!result.raw) {
          return yield* new NativeError({
            message: `Story could not be unlocked: ${result.message}`,
          });
        }

        return result.raw;
      });

      return NativeAddon.of({ content, unlock });
    }),
  );
}
