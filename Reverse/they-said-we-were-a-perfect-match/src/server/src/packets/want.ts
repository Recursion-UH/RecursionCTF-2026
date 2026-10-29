import { Context, Effect, Layer } from "effect";
import { MSG_REGION } from "../../../gen/packet.ts";
import type { Frame } from "../protocol/frame.ts";
import { decodeWant, encodeRegion } from "../protocol/messages.ts";
import { Program } from "../program/program.ts";
import { Inactivity } from "../session/inactivity.ts";
import { Sessions, type SendError } from "../session/sessions.ts";
import type { PeerId } from "../transport.ts";
import { WorldMembership } from "../world/membership.ts";

export class WantHandler extends Context.Service<
  WantHandler,
  {
    readonly handle: (
      peer: PeerId,
      frame: Frame,
    ) => Effect.Effect<void, SendError>;
  }
>()("@app/WantHandler") {
  static readonly layer = Layer.effect(
    WantHandler,
    Effect.gen(function* () {
      const sessions = yield* Sessions;
      const membership = yield* WorldMembership;
      const program = yield* Program;
      const inactivity = yield* Inactivity;

      const handle = Effect.fn("WantHandler.handle")(function* (
        peer: PeerId,
        frame: Frame,
      ) {
        const request = decodeWant(frame.payload);
        if (!request || !(yield* membership.find(peer))) {
          return;
        }

        const code = program.region(request.region);
        if (!code || !(yield* sessions.allowWant(peer))) {
          return;
        }

        const payload = yield* encodeRegion(request.region, code);
        yield* sessions.send(peer, MSG_REGION, payload);
        yield* inactivity.touch(peer);
      });

      return { handle };
    }),
  );
}
