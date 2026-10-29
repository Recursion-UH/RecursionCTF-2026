import { Context, Effect, HashMap, Layer, Option, Ref } from "effect";
import { MSG_SNAPSHOT, type SnapshotRecord } from "../../gen/packet.ts";
import { encodeSnapshot } from "./protocol/messages.ts";
import { Sessions } from "./session/sessions.ts";
import type { PeerId } from "./transport.ts";
import { WorldMembership } from "./world/membership.ts";
import { Players, type PlayerState } from "./world/players.ts";

const REFRESH_MS = 1000;

export class Snapshots extends Context.Service<
  Snapshots,
  {
    readonly tick: (now: number) => Effect.Effect<void>;
  }
>()("@app/Snapshots") {
  static readonly layer = Layer.effect(
    Snapshots,
    Effect.gen(function* () {
      const sessions = yield* Sessions;
      const players = yield* Players;
      const membership = yield* WorldMembership;
      const lastSent = yield* Ref.make(HashMap.empty<PeerId, number>());

      const deliver = Effect.fn("Snapshots.deliver")(function* (
        peer: PeerId,
        payload: Buffer,
        now: number,
      ) {
        const sent = yield* sessions
          .sendUnreliable(peer, MSG_SNAPSHOT, payload)
          .pipe(
            Effect.as(true),
            Effect.orElseSucceed(() => false),
          );
        if (sent) {
          yield* Ref.update(lastSent, HashMap.set(peer, now));
        }
      });

      const tick = Effect.fn("Snapshots.tick")(function* (now: number) {
        const states = yield* players.all;
        const dirty = new Set(yield* players.takeDirty);
        const active = new Set(states.map((state) => state.peer));
        yield* Ref.update(
          lastSent,
          HashMap.filter((_, peer) => active.has(peer)),
        );

        const worlds = new Map<number, PlayerState[]>();
        for (const state of states) {
          const group = worlds.get(state.world);
          if (group) {
            group.push(state);
          } else {
            worlds.set(state.world, [state]);
          }
        }

        const sent = yield* Ref.get(lastSent);

        for (const [world, group] of worlds) {
          group.sort((left, right) => left.slot - right.slot);

          const due = group.filter((state) => {
            const last = Option.getOrUndefined(HashMap.get(sent, state.peer));
            return (
              dirty.has(world) || last === undefined || now - last >= REFRESH_MS
            );
          });
          if (due.length === 0) {
            continue;
          }

          let occupied = 0;
          const records: SnapshotRecord[] = [];
          for (const state of group) {
            occupied |= 1 << state.slot;
            const name = yield* membership.nameOf(state.peer);
            records.push({
              x: state.x,
              y: state.y,
              facing: state.facing,
              flags: state.flags,
              name: name ?? { length: 0, value: Buffer.alloc(0) },
            });
          }

          const template = yield* encodeSnapshot({
            self: group[0]!.slot,
            occupied,
            records,
          }).pipe(Effect.orElseSucceed(() => null));
          if (!template) {
            continue;
          }

          for (const state of due) {
            const payload = Buffer.from(template);
            payload.writeUInt8(state.slot, 0); // We don't need to encode the snapshot again
            yield* deliver(state.peer, payload, now);
          }
        }
      });

      return { tick };
    }),
  );
}
