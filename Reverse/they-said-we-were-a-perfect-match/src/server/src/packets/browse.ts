import { Context, Effect, Layer } from "effect";
import { MSG_BROWSER } from "../../../gen/packet.ts";
import type { Frame } from "../protocol/frame.ts";
import {
  decodeBrowserRequest,
  encodeBrowserReply,
} from "../protocol/messages.ts";
import { Inactivity } from "../session/inactivity.ts";
import { Sessions, type SendError } from "../session/sessions.ts";
import type { PeerId } from "../transport.ts";
import { WorldMembership } from "../world/membership.ts";

export class BrowseHandler extends Context.Service<
  BrowseHandler,
  {
    readonly handle: (
      peer: PeerId,
      frame: Frame,
    ) => Effect.Effect<void, SendError>;
  }
>()("@app/BrowseHandler") {
  static readonly layer = Layer.effect(
    BrowseHandler,
    Effect.gen(function* () {
      const sessions = yield* Sessions;
      const membership = yield* WorldMembership;
      const inactivity = yield* Inactivity;

      const handle = Effect.fn("BrowseHandler.handle")(function* (
        peer: PeerId,
        frame: Frame,
      ) {
        const request = decodeBrowserRequest(frame.payload);
        if (!request || !(yield* sessions.allowBrowse(peer))) {
          return;
        }

        yield* inactivity.touch(peer);
        const reply = yield* membership.browse(request);
        const payload = yield* encodeBrowserReply(reply);
        yield* sessions.send(peer, MSG_BROWSER, payload);
      });

      return { handle };
    }),
  );
}
