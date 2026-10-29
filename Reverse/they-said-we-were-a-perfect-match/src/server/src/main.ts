import { Effect, Layer, References } from "effect";
import { ServerConfig } from "./config.ts";
import { BrowseHandler } from "./packets/browse.ts";
import { DialogHandler } from "./packets/dialog.ts";
import { EditHandler } from "./packets/edit.ts";
import { HelloHandler } from "./packets/hello.ts";
import { InputHandler } from "./packets/input.ts";
import { PacketHandlers } from "./packets/router.ts";
import { SpawnHandler } from "./packets/spawn.ts";
import { WantHandler } from "./packets/want.ts";
import { Program } from "./program/program.ts";
import { Puzzles } from "./program/puzzles.ts";
import { ProgramUploader } from "./program/uploader.ts";
import { runServer } from "./server.ts";
import { Snapshots } from "./snapshots.ts";
import { Inactivity } from "./session/inactivity.ts";
import { RateLimits } from "./session/rate-limits.ts";
import { SessionRegistry } from "./session/registry.ts";
import { Sessions } from "./session/sessions.ts";
import { Transport } from "./transport.ts";
import { WorldCatalog } from "./world/catalog.ts";
import { WorldHistory } from "./world/history.ts";
import { WorldMembership } from "./world/membership.ts";
import { Players } from "./world/players.ts";

const loggingLayer = Layer.unwrap(
  Effect.map(ServerConfig, ({ logLevel }) =>
    Layer.succeed(References.MinimumLogLevel, logLevel),
  ),
).pipe(Layer.provide(ServerConfig.layer));

const appLayer = PacketHandlers.layer
  .pipe(
    Layer.provideMerge(HelloHandler.layer),
    Layer.provideMerge(BrowseHandler.layer),
    Layer.provideMerge(SpawnHandler.layer),
    Layer.provideMerge(WantHandler.layer),
    Layer.provideMerge(Snapshots.layer),
    Layer.provideMerge(InputHandler.layer),
    Layer.provideMerge(DialogHandler.layer),
    Layer.provideMerge(EditHandler.layer),
    Layer.provideMerge(WorldHistory.layer),
    Layer.provideMerge(Inactivity.layer),
    Layer.provideMerge(Players.layer),
    Layer.provideMerge(ProgramUploader.layer),
    Layer.provideMerge(Puzzles.layer),
    Layer.provideMerge(Program.layer),
    Layer.provideMerge(WorldCatalog.layer),
    Layer.provideMerge(WorldMembership.layer),
    Layer.provideMerge(Sessions.layer),
  )
  .pipe(
    Layer.provideMerge(SessionRegistry.layer),
    Layer.provideMerge(RateLimits.layer),
    Layer.provideMerge(Transport.layer),
    Layer.provideMerge(ServerConfig.layer),
    Layer.provideMerge(loggingLayer),
  );

const program = Effect.gen(function* () {
  const { port, logLevel } = yield* ServerConfig;
  yield* Effect.logInfo(`Listening on UDP port ${port}`).pipe(
    Effect.annotateLogs("logLevel", logLevel),
  );
  return yield* runServer;
}).pipe(Effect.provide(appLayer));

// Bun --hot re-evaluates modules, so the previous run is only reachable on globalThis.
declare global {
  var tswwapmServer:
    | { controller: AbortController; done: Promise<void> }
    | undefined;
}

if (globalThis.tswwapmServer) {
  globalThis.tswwapmServer.controller.abort();
  await globalThis.tswwapmServer.done;
}

const controller = new AbortController();
const done = Effect.runPromise(program, { signal: controller.signal }).catch(
  (error) => {
    if (!controller.signal.aborted) {
      console.error(error);
      process.exitCode = 1;
    }
  },
);

globalThis.tswwapmServer = { controller, done };
