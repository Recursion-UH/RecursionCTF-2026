import { Context, Effect, Layer, Match } from "effect";
import { MSG_CELL_UPDATE } from "../../../gen/packet.ts";
import type { Frame } from "../protocol/frame.ts";
import { decodeEdit, encodeCellUpdate } from "../protocol/messages.ts";
import { Inactivity } from "../session/inactivity.ts";
import {
  Sessions,
  type BroadcastError,
  type SendError,
} from "../session/sessions.ts";
import type { PeerId } from "../transport.ts";
import { WorldCatalog } from "../world/catalog.ts";
import { targetOf } from "../world/edits.ts";
import { WorldMembership } from "../world/membership.ts";
import { Players } from "../world/players.ts";

export class EditHandler extends Context.Service<
  EditHandler,
  {
    readonly handle: (
      peer: PeerId,
      frame: Frame,
    ) => Effect.Effect<void, SendError | BroadcastError>;
  }
>()("@app/EditHandler") {
  static readonly layer = Layer.effect(
    EditHandler,
    Effect.gen(function* () {
      const sessions = yield* Sessions;
      const membership = yield* WorldMembership;
      const players = yield* Players;
      const catalog = yield* WorldCatalog;
      const inactivity = yield* Inactivity;

      const handle = Effect.fn("EditHandler.handle")(function* (
        peer: PeerId,
        frame: Frame,
      ) {
        const request = decodeEdit(frame.payload);
        if (!request) {
          return;
        }

        const member = yield* membership.find(peer);
        const roster = yield* players.all;
        const player = roster.find((value) => value.peer === peer);
        if (!member || !player) {
          return;
        }

        yield* Match.valueTags(yield* sessions.allowEdit(peer), {
          ok: () =>
            Effect.gen(function* () {
              yield* inactivity.touch(peer);

              const target = targetOf(player.x, player.y, player.facing);
              if (!target) {
                return;
              }

              const cell = yield* catalog.edit(
                member.world,
                target.x,
                target.y,
                request.action,
                roster.filter((value) => value.world === member.world),
              );
              if (!cell) {
                return;
              }

              const payload = yield* encodeCellUpdate({
                x: target.x,
                y: target.y,
                cell,
              });
              yield* sessions.broadcastTo(
                yield* membership.membersOf(member.world),
                MSG_CELL_UPDATE,
                payload,
              );
            }),
          drop: () => Effect.void,
          limited: ({ notice }) => sessions.sendNotice(peer, notice),
        });
      });

      return { handle };
    }),
  );
}
