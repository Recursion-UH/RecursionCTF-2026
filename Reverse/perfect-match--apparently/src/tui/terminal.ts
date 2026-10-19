import type { CliRenderer } from "@opentui/core";
import { createCliRenderer } from "@opentui/core";
import { Context, Effect, Layer } from "effect";

export class Terminal extends Context.Service<Terminal, CliRenderer>()("pma/tui/Terminal") {
  static readonly layer = Layer.effect(
    Terminal,
    Effect.acquireRelease(
      Effect.promise(() => createCliRenderer({ exitOnCtrlC: false, exitSignals: [] })),
      (renderer) => Effect.sync(() => renderer.destroy()),
    ),
  );
}
