import { Context, Effect, HashMap, HashSet, Layer, Option, Ref } from "effect";
import { PlayerFacing, PlayerFlags } from "../../../gen/packet.ts";
import type { PeerId } from "../transport.ts";
import type { Placement } from "./membership.ts";

export interface PlayerState {
  readonly peer: PeerId;
  readonly world: number;
  readonly slot: number;
  readonly x: number;
  readonly y: number;
  readonly facing: PlayerFacing;
  readonly flags: PlayerFlags;
}

interface WorldPlayers {
  readonly peers: HashMap.HashMap<PeerId, PlayerState>;
  readonly dirty: HashSet.HashSet<number>;
}

const alive: PlayerFlags = PlayerFlags.ALIVE;

const validFacing = (facing: number): facing is PlayerFacing =>
  Number.isInteger(facing) && facing >= 0 && facing < PlayerFacing.COUNT;

export class Players extends Context.Service<
  Players,
  {
    readonly join: (
      peer: PeerId,
      placement: Placement,
      spawn: { readonly x: number; readonly y: number },
    ) => Effect.Effect<void>;
    readonly leave: (peer: PeerId) => Effect.Effect<void>;
    readonly move: (
      peer: PeerId,
      x: number,
      y: number,
      facing: PlayerFacing,
    ) => Effect.Effect<boolean>;
    readonly all: Effect.Effect<readonly PlayerState[]>;
    readonly takeDirty: Effect.Effect<readonly number[]>;
  }
>()("@app/Players") {
  static readonly layer = Layer.effect(
    Players,
    Effect.gen(function* () {
      const state = yield* Ref.make<WorldPlayers>({
        peers: HashMap.empty(),
        dirty: HashSet.empty(),
      });

      const join = Effect.fn("Players.join")(function* (
        peer: PeerId,
        placement: Placement,
        spawn: { readonly x: number; readonly y: number },
      ) {
        yield* Ref.update(state, (current) => ({
          peers: HashMap.set(current.peers, peer, {
            peer,
            world: placement.world,
            slot: placement.slot,
            x: spawn.x,
            y: spawn.y,
            facing: PlayerFacing.DOWN,
            flags: alive,
          }),
          dirty: HashSet.add(current.dirty, placement.world),
        }));
      });

      const leave = Effect.fn("Players.leave")(function* (peer: PeerId) {
        yield* Ref.update(state, (current) =>
          Option.match(HashMap.get(current.peers, peer), {
            onNone: () => current,
            onSome: (player) => ({
              peers: HashMap.remove(current.peers, peer),
              dirty: HashSet.add(current.dirty, player.world),
            }),
          }),
        );
      });

      const move = Effect.fn("Players.move")(function* (
        peer: PeerId,
        x: number,
        y: number,
        facing: PlayerFacing,
      ) {
        return yield* Ref.modify(state, (current) =>
          Option.match(HashMap.get(current.peers, peer), {
            onNone: () => [false, current] as const,
            onSome: (player) =>
              !validFacing(facing) ||
              (x === player.x && y === player.y && facing === player.facing)
                ? ([false, current] as const)
                : ([
                    true,
                    {
                      peers: HashMap.set(current.peers, peer, {
                        ...player,
                        x,
                        y,
                        facing,
                      }),
                      dirty: HashSet.add(current.dirty, player.world),
                    },
                  ] as const),
          }),
        );
      });

      const all = Effect.map(Ref.get(state), (current) => [
        ...HashMap.values(current.peers),
      ]);

      const takeDirty = Ref.modify(
        state,
        (current) =>
          [[...current.dirty], { ...current, dirty: HashSet.empty() }] as const,
      );

      return { join, leave, move, all, takeDirty };
    }),
  );
}
