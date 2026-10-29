import { Context, Effect, Layer } from "effect";
import { acceptHello, type HelloError } from "../protocol/hello.ts";
import type { Frame } from "../protocol/frame.ts";
import { Inactivity } from "../session/inactivity.ts";
import { Sessions, type SendError } from "../session/sessions.ts";
import type { PeerId } from "../transport.ts";

export class HelloHandler extends Context.Service<
  HelloHandler,
  {
    readonly handle: (
      peer: PeerId,
      frame: Frame,
    ) => Effect.Effect<void, HelloError | SendError>;
  }
>()("@app/HelloHandler") {
  static readonly layer = Layer.effect(
    HelloHandler,
    Effect.gen(function* () {
      const sessions = yield* Sessions;
      const inactivity = yield* Inactivity;

      const handle = Effect.fn("HelloHandler.handle")(function* (
        peer: PeerId,
        frame: Frame,
      ) {
        const exchange = yield* acceptHello(frame);
        if (exchange) {
          yield* sessions.establish(peer, exchange.message, exchange.keys);
          yield* inactivity.touch(peer);
          yield* Effect.logInfo("Session established").pipe(
            Effect.annotateLogs("peer", peer),
          );
        }
      });

      return { handle };
    }),
  );
}
