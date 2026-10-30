import { Context, Effect, HashMap, Layer, Option, Ref } from "effect";
import type { FrameKeys } from "../protocol/frame.ts";
import type { SessionKeys } from "../protocol/hello.ts";
import {
  NET_CHANNEL_RELIABLE,
  NET_CHANNEL_SNAPSHOT,
} from "../../../gen/packet.ts";
import type { PeerId } from "../transport.ts";
import { SessionError } from "./errors.ts";

const channels = [NET_CHANNEL_RELIABLE, NET_CHANNEL_SNAPSHOT] as const;

interface PeerSession {
  readonly address: string;
  readonly keys: SessionKeys | null;
  readonly sequenceIn: readonly number[];
  readonly sequenceOut: readonly number[];
}

export interface Outbound {
  readonly sequence: number;
  readonly keys: SessionKeys;
}

export interface Inbound {
  readonly established: boolean;
}

type Reservation =
  | { readonly _tag: "missing" }
  | { readonly _tag: "exhausted" }
  | { readonly _tag: "reserved"; readonly outbound: Outbound };

const isChannel = (channel: number): channel is 0 | 1 =>
  channels.includes(channel as 0 | 1);

const distance = (sequence: number, last: number): number =>
  (sequence - last + 0x100000000) % 0x100000000;

export class SessionRegistry extends Context.Service<
  SessionRegistry,
  {
    readonly create: (peer: PeerId, address: string) => Effect.Effect<void>;
    readonly remove: (peer: PeerId) => Effect.Effect<void>;
    readonly countOnAddress: (address: string) => Effect.Effect<number>;
    readonly addressOf: (peer: PeerId) => Effect.Effect<string | null>;
    readonly isEstablished: (peer: PeerId) => Effect.Effect<boolean>;
    readonly receiveKeys: (
      peer: PeerId,
    ) => Effect.Effect<{ readonly keys: FrameKeys | null } | null>;
    readonly acceptInbound: (
      peer: PeerId,
      channel: number,
      sequence: number,
    ) => Effect.Effect<Inbound | null>;
    readonly reserveOutbound: (
      peer: PeerId,
      channel: number,
    ) => Effect.Effect<Outbound | null, SessionError>;
    readonly commitOutbound: (
      peer: PeerId,
      channel: number,
      sequence: number,
    ) => Effect.Effect<void>;
    readonly prepareEstablish: (
      peer: PeerId,
    ) => Effect.Effect<number | null, SessionError>;
    readonly commitEstablish: (
      peer: PeerId,
      sequence: number,
      keys: SessionKeys,
    ) => Effect.Effect<void>;
    readonly establishedPeers: Effect.Effect<readonly PeerId[]>;
  }
>()("@app/SessionRegistry") {
  static readonly layer = Layer.effect(
    SessionRegistry,
    Effect.gen(function* () {
      const peers = yield* Ref.make(HashMap.empty<PeerId, PeerSession>());

      const modify = <A>(
        peer: PeerId,
        transition: (session: PeerSession) => readonly [A, PeerSession],
      ): Effect.Effect<Option.Option<A>> =>
        Ref.modify(peers, (state) =>
          Option.match(HashMap.get(state, peer), {
            onNone: () => [Option.none<A>(), state] as const,
            onSome: (session) => {
              const [value, next] = transition(session);
              return [Option.some(value), HashMap.set(state, peer, next)];
            },
          }),
        );

      const create = Effect.fn("SessionRegistry.create")(function* (
        peer: PeerId,
        address: string,
      ) {
        const session: PeerSession = {
          address,
          keys: null,
          sequenceIn: channels.map(() => 0),
          sequenceOut: channels.map(() => 0),
        };
        yield* Ref.update(peers, HashMap.set(peer, session));
      });

      const remove = Effect.fn("SessionRegistry.remove")(function* (
        peer: PeerId,
      ) {
        yield* Ref.update(peers, HashMap.remove(peer));
      });

      const countOnAddress = Effect.fn("SessionRegistry.countOnAddress")(
        function* (address: string) {
          const state = yield* Ref.get(peers);
          let count = 0;
          for (const [, session] of HashMap.entries(state)) {
            if (session.address === address) {
              count += 1;
            }
          }

          return count;
        },
      );

      const addressOf = Effect.fn("SessionRegistry.addressOf")(function* (
        peer: PeerId,
      ) {
        const state = yield* Ref.get(peers);
        return Option.match(HashMap.get(state, peer), {
          onNone: () => null,
          onSome: (session) => session.address,
        });
      });

      const isEstablished = Effect.fn("SessionRegistry.isEstablished")(
        function* (peer: PeerId) {
          const state = yield* Ref.get(peers);
          return Option.match(HashMap.get(state, peer), {
            onNone: () => false,
            onSome: (session) => session.keys !== null,
          });
        },
      );

      const receiveKeys = Effect.fn("SessionRegistry.receiveKeys")(function* (
        peer: PeerId,
      ) {
        const state = yield* Ref.get(peers);
        return Option.match(HashMap.get(state, peer), {
          onNone: () => null,
          onSome: ({ keys }) => ({
            keys: keys ? { encryption: keys.encC2s, mac: keys.macC2s } : null,
          }),
        });
      });

      const acceptInbound = Effect.fn("SessionRegistry.acceptInbound")(
        function* (peer: PeerId, channel: number, sequence: number) {
          if (!isChannel(channel)) {
            return null;
          }

          const accepted = yield* modify(
            peer,
            (session): readonly [Inbound | null, PeerSession] => {
              const last = session.sequenceIn[channel]!;
              const gap = distance(sequence, last);
              if (gap === 0 || gap > 0x7fffffff) {
                return [null, session];
              }

              const sequenceIn = session.sequenceIn.map((value, index) =>
                index === channel ? sequence : value,
              );
              return [
                { established: session.keys !== null },
                { ...session, sequenceIn },
              ];
            },
          );
          return Option.getOrElse(accepted, () => null);
        },
      );

      const reserveOutbound = Effect.fn("SessionRegistry.reserveOutbound")(
        function* (peer: PeerId, channel: number) {
          if (!isChannel(channel)) {
            return null;
          }

          const reserved = yield* modify(
            peer,
            (session): readonly [Reservation, PeerSession] => {
              const last = session.sequenceOut[channel]!;
              if (!session.keys) {
                return [{ _tag: "missing" }, session];
              }

              if (last === 0xffffffff) {
                return [{ _tag: "exhausted" }, session];
              }

              return [
                {
                  _tag: "reserved",
                  outbound: { sequence: last + 1, keys: session.keys },
                },
                session,
              ];
            },
          );

          const result = Option.getOrElse(reserved, (): Reservation => ({
            _tag: "missing",
          }));
          if (result._tag === "exhausted") {
            return yield* new SessionError({ message: "Sequence exhausted" });
          }

          return result._tag === "reserved" ? result.outbound : null;
        },
      );

      const commitOutbound = Effect.fn("SessionRegistry.commitOutbound")(
        function* (peer: PeerId, channel: number, sequence: number) {
          if (!isChannel(channel)) {
            return;
          }

          yield* modify(peer, (session): readonly [void, PeerSession] => {
            const sequenceOut = session.sequenceOut.map((value, index) =>
              index === channel ? sequence : value,
            );
            return [undefined, { ...session, sequenceOut }];
          });
        },
      );

      const prepareEstablish = Effect.fn("SessionRegistry.prepareEstablish")(
        function* (peer: PeerId) {
          type Preparation =
            | { readonly _tag: "missing" }
            | { readonly _tag: "exhausted" }
            | { readonly _tag: "ready"; readonly sequence: number };

          const prepared = yield* modify(
            peer,
            (session): readonly [Preparation, PeerSession] => {
              if (session.keys) {
                return [{ _tag: "missing" }, session];
              }

              const last = session.sequenceOut[NET_CHANNEL_RELIABLE]!;
              if (last === 0xffffffff) {
                return [{ _tag: "exhausted" }, session];
              }

              return [{ _tag: "ready", sequence: last + 1 }, session];
            },
          );
          const result = Option.getOrElse(prepared, (): Preparation => ({
            _tag: "missing",
          }));
          if (result._tag === "exhausted") {
            return yield* new SessionError({ message: "Sequence exhausted" });
          }
          return result._tag === "ready" ? result.sequence : null;
        },
      );

      const commitEstablish = Effect.fn("SessionRegistry.commitEstablish")(
        function* (peer: PeerId, sequence: number, keys: SessionKeys) {
          yield* modify(peer, (session): readonly [void, PeerSession] => {
            if (session.keys) {
              return [undefined, session];
            }

            const sequenceOut = session.sequenceOut.map((value, index) =>
              index === NET_CHANNEL_RELIABLE ? sequence : value,
            );
            return [undefined, { ...session, keys, sequenceOut }];
          });
        },
      );

      const establishedPeers = Effect.map(Ref.get(peers), (state) =>
        [...HashMap.entries(state)].flatMap(([peer, session]) =>
          session.keys ? [peer] : [],
        ),
      );

      return {
        create,
        remove,
        countOnAddress,
        addressOf,
        isEstablished,
        receiveKeys,
        acceptInbound,
        reserveOutbound,
        commitOutbound,
        prepareEstablish,
        commitEstablish,
        establishedPeers,
      };
    }),
  );
}
