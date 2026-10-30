import { Context, Effect, Layer, Match } from "effect";
import type { Frame } from "../protocol/frame.ts";
import { decodeInput } from "../protocol/messages.ts";
import { Inactivity } from "../session/inactivity.ts";
import { Sessions, type SendError } from "../session/sessions.ts";
import type { PeerId } from "../transport.ts";
import { Players } from "../world/players.ts";

export class InputHandler extends Context.Service<
  InputHandler,
  {
    readonly handle: (
      peer: PeerId,
      frame: Frame,
    ) => Effect.Effect<void, SendError>;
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
        if (!input) {
          return;
        }

        yield* Match.valueTags(yield* sessions.allowInput(peer), {
          ok: () =>
            Effect.gen(function* () {
              yield* inactivity.touch(peer);
              yield* players.move(peer, input.x, input.y, input.facing);
            }),
          drop: () => Effect.void,
          limited: ({ notice }) => sessions.sendNotice(peer, notice),
        });
      });

      return { handle };
    }),
  );
}
