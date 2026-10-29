import { Clock, Context, Effect, HashMap, Layer, Option, Ref } from "effect";
import type { PeerId } from "../transport.ts";

const MENU_IDLE_MS = 16_000;
const WORLD_IDLE_MS = 64_000;

type Mode = "menu" | "world";

interface Activity {
  readonly mode: Mode;
  readonly deadline: number;
}

const window = (mode: Mode): number =>
  mode === "world" ? WORLD_IDLE_MS : MENU_IDLE_MS;

export class Inactivity extends Context.Service<
  Inactivity,
  {
    readonly connect: (peer: PeerId) => Effect.Effect<void>;
    readonly touch: (peer: PeerId) => Effect.Effect<void>;
    readonly enterWorld: (peer: PeerId) => Effect.Effect<void>;
    readonly leaveWorld: (peer: PeerId) => Effect.Effect<void>;
    readonly disconnect: (peer: PeerId) => Effect.Effect<void>;
    readonly expired: (now: number) => Effect.Effect<readonly PeerId[]>;
  }
>()("@app/Inactivity") {
  static readonly layer = Layer.effect(
    Inactivity,
    Effect.gen(function* () {
      const peers = yield* Ref.make(HashMap.empty<PeerId, Activity>());

      const set = Effect.fn("Inactivity.set")(function* (
        peer: PeerId,
        mode: Mode,
      ) {
        const now = yield* Clock.currentTimeMillis;
        yield* Ref.update(
          peers,
          HashMap.set(peer, { mode, deadline: now + window(mode) }),
        );
      });

      const connect = Effect.fn("Inactivity.connect")(function* (peer: PeerId) {
        yield* set(peer, "menu");
      });

      const touch = Effect.fn("Inactivity.touch")(function* (peer: PeerId) {
        const now = yield* Clock.currentTimeMillis;
        yield* Ref.update(peers, (state) =>
          Option.match(HashMap.get(state, peer), {
            onNone: () => state,
            onSome: (activity) =>
              HashMap.set(state, peer, {
                mode: activity.mode,
                deadline: now + window(activity.mode),
              }),
          }),
        );
      });

      const enterWorld = Effect.fn("Inactivity.enterWorld")(function* (
        peer: PeerId,
      ) {
        yield* set(peer, "world");
      });

      const leaveWorld = Effect.fn("Inactivity.leaveWorld")(function* (
        peer: PeerId,
      ) {
        yield* set(peer, "menu");
      });

      const disconnect = Effect.fn("Inactivity.disconnect")(function* (
        peer: PeerId,
      ) {
        yield* Ref.update(peers, HashMap.remove(peer));
      });

      const expired = Effect.fn("Inactivity.expired")(function* (now: number) {
        const state = yield* Ref.get(peers);
        return [...HashMap.entries(state)].flatMap(([peer, activity]) =>
          activity.deadline <= now ? [peer] : [],
        );
      });

      return {
        connect,
        touch,
        enterWorld,
        leaveWorld,
        disconnect,
        expired,
      };
    }),
  );
}
