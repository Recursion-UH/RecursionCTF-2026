import { Context, Effect, HashMap, Layer, Option, Ref } from "effect";
import { MSG_TEXT, TextKind } from "../../../gen/packet.ts";
import { encodeText } from "../protocol/messages.ts";
import {
  Sessions,
  type BroadcastError,
  type SendError,
} from "../session/sessions.ts";
import type { PeerId } from "../transport.ts";
import { WorldMembership } from "./membership.ts";

const HISTORY_LIMIT = 64;
const CHAT_LENGTH = 32;

export const chatLine = (name: string, body: Uint8Array): string => {
  const line = Buffer.from(body.subarray(0, CHAT_LENGTH))
    .toString("latin1")
    .replace(/[^\x20-\x7e]/g, " ")
    .replace(/ +$/, "");
  return line.length === 0 ? "" : `${name}: ${line}`;
};

export class WorldHistory extends Context.Service<
  WorldHistory,
  {
    readonly say: (
      world: number,
      value: string,
    ) => Effect.Effect<void, SendError | BroadcastError>;
    readonly replay: (
      peer: PeerId,
      world: number,
    ) => Effect.Effect<void, SendError>;
  }
>()("@app/WorldHistory") {
  static readonly layer = Layer.effect(
    WorldHistory,
    Effect.gen(function* () {
      const sessions = yield* Sessions;
      const membership = yield* WorldMembership;
      const lines = yield* Ref.make(
        HashMap.empty<number, readonly Uint8Array[]>(),
      );

      const record = Effect.fn("WorldHistory.record")(function* (
        world: number,
        value: string,
      ) {
        const payload = yield* encodeText(TextKind.WORLD, value);
        yield* Ref.update(lines, (history) =>
          HashMap.set(
            history,
            world,
            [
              ...Option.getOrElse(HashMap.get(history, world), () => []),
              payload,
            ].slice(-HISTORY_LIMIT),
          ),
        );
        return payload;
      });

      const say = Effect.fn("WorldHistory.say")(function* (
        world: number,
        value: string,
      ) {
        const payload = yield* record(world, value);
        yield* sessions.broadcastTo(
          yield* membership.membersOf(world),
          MSG_TEXT,
          payload,
        );
      });

      const replay = Effect.fn("WorldHistory.replay")(function* (
        peer: PeerId,
        world: number,
      ) {
        const history = yield* Ref.get(lines);
        yield* Effect.forEach(
          Option.getOrElse(HashMap.get(history, world), () => []),
          (payload) => sessions.send(peer, MSG_TEXT, payload),
          { discard: true },
        );
      });

      return { say, replay };
    }),
  );
}
