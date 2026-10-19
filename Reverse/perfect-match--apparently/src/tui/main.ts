import { BunFileSystem, BunPath, BunRuntime } from "@effect/platform-bun";
import { Effect, Layer } from "effect";
import { App } from "./app.ts";
import { NativeAddon } from "./assets.ts";
import { Game } from "./game.ts";
import { Library } from "./library.ts";
import { Terminal } from "./terminal.ts";

const libraryLayer = Library.layer.pipe(
  Layer.provide(NativeAddon.layer),
  Layer.provide(Layer.merge(BunFileSystem.layer, BunPath.layer)),
);

const appLayer = App.layer.pipe(
  Layer.provide(Layer.mergeAll(Game.layer, Terminal.layer, libraryLayer)),
);

BunRuntime.runMain(
  Effect.gen(function* () {
    const app = yield* App;
    yield* app.run;
  }).pipe(Effect.provide(appLayer)),
);
