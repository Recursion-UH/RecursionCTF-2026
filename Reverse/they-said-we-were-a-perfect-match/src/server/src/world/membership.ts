import { randomBytes } from "node:crypto";
import { Context, Effect, HashMap, Layer, Option, Ref } from "effect";
import type {
  BrowserReplyMessage,
  BrowserRequestMessage,
  Text,
} from "../../../gen/packet.ts";
import { Reason } from "../../../gen/packet.ts";
import type { PeerId } from "../transport.ts";
import {
  PLAYER_NAME_LENGTH,
  PLAYER_NAME_SUFFIX_LENGTH,
  PLAYERS_PER_WORLD,
  WORLD_ANY_ID,
  WORLD_COUNT,
} from "./constants.ts";

const FALLBACK_NAME = "Felic";

const sanitizeName = (name: Text): Text => {
  const bytes = name.value
    .subarray(0, PLAYER_NAME_LENGTH)
    .map((byte) => (byte >= 0x20 && byte <= 0x7e ? byte : 0x20));
  const value = Buffer.from(bytes).toString().trimEnd();
  const clean = value.length === 0 ? FALLBACK_NAME : value;
  return { length: clean.length, value: Buffer.from(clean) };
};

const disambiguate = (
  name: Text,
  taken: readonly Text[],
  suffix: string,
): Text => {
  const same = (other: Text) => Buffer.compare(other.value, name.value) === 0;
  if (!taken.some(same)) {
    return name;
  }

  const value = `${Buffer.from(name.value).toString()}_${suffix}`;
  return { length: value.length, value: Buffer.from(value) };
};

interface Member {
  readonly world: number;
  readonly slot: number;
  readonly name: Text;
}

interface MembershipState {
  readonly slots: (PeerId | null)[][];
  readonly members: HashMap.HashMap<PeerId, Member>;
}

export interface Placement {
  readonly world: number;
  readonly slot: number;
}

export interface Departure {
  readonly world: number;
  readonly name: Text;
}

export type JoinResult =
  | (Placement & { readonly _tag: "joined"; readonly name: Text })
  | { readonly _tag: "rejected"; readonly reason: Reason }
  | { readonly _tag: "duplicate" };

const validWorld = (world: number): boolean =>
  Number.isInteger(world) && world >= 0 && world < WORLD_COUNT;

export class WorldMembership extends Context.Service<
  WorldMembership,
  {
    readonly join: (
      world: number,
      peer: PeerId,
      name: Text,
    ) => Effect.Effect<JoinResult>;
    readonly leave: (peer: PeerId) => Effect.Effect<Departure | null>;
    readonly find: (peer: PeerId) => Effect.Effect<Placement | null>;
    readonly nameOf: (peer: PeerId) => Effect.Effect<Text | null>;
    readonly membersOf: (world: number) => Effect.Effect<readonly PeerId[]>;
    readonly browse: (
      request: BrowserRequestMessage,
    ) => Effect.Effect<BrowserReplyMessage>;
  }
>()("@app/WorldMembership") {
  static readonly layer = Layer.effect(
    WorldMembership,
    Effect.gen(function* () {
      const state = yield* Ref.make<MembershipState>({
        slots: Array.from({ length: WORLD_COUNT }, () =>
          Array.from({ length: PLAYERS_PER_WORLD }, () => null),
        ),
        members: HashMap.empty(),
      });

      const join = Effect.fn("WorldMembership.join")(function* (
        world: number,
        peer: PeerId,
        name: Text,
      ) {
        const suffix = randomBytes(PLAYER_NAME_SUFFIX_LENGTH / 2).toString(
          "hex",
        );
        return yield* Ref.modify(
          state,
          (current): readonly [JoinResult, MembershipState] => {
            if (Option.isSome(HashMap.get(current.members, peer))) {
              return [{ _tag: "duplicate" }, current] as const;
            }

            if (world !== WORLD_ANY_ID && !validWorld(world)) {
              return [
                { _tag: "rejected", reason: Reason.WORLD_MISSING },
                current,
              ] as const;
            }

            const candidates =
              world === WORLD_ANY_ID
                ? Array.from({ length: WORLD_COUNT }, (_, index) => index)
                : [world];

            for (const candidate of candidates) {
              const row = current.slots[candidate]!;
              const slot = row.indexOf(null);
              if (slot === -1) {
                continue;
              }

              const member = {
                world: candidate,
                slot,
                name: disambiguate(
                  sanitizeName(name),
                  [...HashMap.values(current.members)]
                    .filter((member) => member.world === candidate)
                    .map((member) => member.name),
                  suffix,
                ),
              };
              return [
                { _tag: "joined", ...member },
                {
                  slots: current.slots.map((row, worldIndex) =>
                    worldIndex === candidate
                      ? row.map((occupant, slotIndex) =>
                          slotIndex === slot ? peer : occupant,
                        )
                      : row,
                  ),
                  members: HashMap.set(current.members, peer, member),
                },
              ] as const;
            }

            return [
              {
                _tag: "rejected",
                reason:
                  world === WORLD_ANY_ID
                    ? Reason.WORLD_MISSING
                    : Reason.SLOT_TAKEN,
              },
              current,
            ] as const;
          },
        );
      });

      const leave = Effect.fn("WorldMembership.leave")(function* (
        peer: PeerId,
      ) {
        return yield* Ref.modify(
          state,
          (current): readonly [Departure | null, MembershipState] =>
            Option.match(HashMap.get(current.members, peer), {
              onNone: () => [null, current] as const,
              onSome: (member) =>
                [
                  { world: member.world, name: member.name },
                  {
                    slots: current.slots.map((row, worldIndex) =>
                      worldIndex === member.world
                        ? row.map((occupant, slotIndex) =>
                            slotIndex === member.slot ? null : occupant,
                          )
                        : row,
                    ),
                    members: HashMap.remove(current.members, peer),
                  },
                ] as const,
            }),
        );
      });

      const find = Effect.fn("WorldMembership.find")(function* (peer: PeerId) {
        const { members } = yield* Ref.get(state);
        return Option.match(HashMap.get(members, peer), {
          onNone: () => null,
          onSome: (member) => ({ world: member.world, slot: member.slot }),
        });
      });

      const nameOf = Effect.fn("WorldMembership.nameOf")(function* (
        peer: PeerId,
      ) {
        const { members } = yield* Ref.get(state);
        return Option.match(HashMap.get(members, peer), {
          onNone: () => null,
          onSome: (member) => member.name,
        });
      });

      const membersOf = Effect.fn("WorldMembership.membersOf")(function* (
        world: number,
      ) {
        if (!validWorld(world)) {
          return [];
        }

        const { slots } = yield* Ref.get(state);
        return slots[world]!.filter((peer): peer is PeerId => peer !== null);
      });

      const browse = Effect.fn("WorldMembership.browse")(function* (
        request: BrowserRequestMessage,
      ) {
        const { slots, members } = yield* Ref.get(state);
        const counts = slots.map(
          (row) => row.filter((peer) => peer !== null).length,
        );
        const roster =
          request.world === WORLD_ANY_ID || !validWorld(request.world)
            ? []
            : slots[request.world]!.flatMap((peer) => {
                if (peer === null) {
                  return [];
                }

                return Option.match(HashMap.get(members, peer), {
                  onNone: () => [],
                  onSome: (member) => [member.name],
                });
              });

        return {
          worldCount: WORLD_COUNT,
          counts,
          maxRoster: PLAYERS_PER_WORLD,
          rosterCount: roster.length,
          roster,
        };
      });

      return { join, leave, find, nameOf, membersOf, browse };
    }),
  );
}
