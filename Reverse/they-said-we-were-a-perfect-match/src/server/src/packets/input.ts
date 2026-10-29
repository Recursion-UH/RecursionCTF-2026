import { Context, Effect, Layer } from "effect";
import type { Frame } from "../protocol/frame.ts";
import { decodeInput } from "../protocol/messages.ts";
import { Inactivity } from "../session/inactivity.ts";
import { Sessions } from "../session/sessions.ts";
import type { PeerId } from "../transport.ts";
import { Players } from "../world/players.ts";

export class InputHandler extends Context.Service<
  InputHandler,
  {
    readonly handle: (peer: PeerId, frame: Frame) => Effect.Effect<void>;
  }
>()("@app/InputHandler") {
  static readonly layer = Layer.effect(
    InputHandler,
    Effect.gen(function* () {
      const sessions = yield* Sessions;
      const players = yield* Players;
      const inactivity = yield* Inactivity;

      const handle = Effect.fn("InputHandler.handle")(function* (
        peer: PeerId,
        frame: Frame,
      ) {
        const input = decodeInput(frame.payload);
        if (!input || !(yield* sessions.allowInput(peer))) {
          return;
        }

        yield* inactivity.touch(peer);
        yield* players.move(peer, input.x, input.y, input.facing);
      });

      return { handle };
    }),
  );
}
