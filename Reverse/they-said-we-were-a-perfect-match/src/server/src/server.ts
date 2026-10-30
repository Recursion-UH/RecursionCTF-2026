import { Clock, Effect, Match, Option } from "effect";
import { PacketHandlers } from "./packets/router.ts";
import { decodeText } from "./protocol/messages.ts";
import { Puzzles } from "./program/puzzles.ts";
import { Inactivity } from "./session/inactivity.ts";
import { Sessions } from "./session/sessions.ts";
import { Snapshots } from "./snapshots.ts";
import {
  EnetEventType,
  Transport,
  type EnetEvent,
  type PeerId,
} from "./transport.ts";
import { WorldHistory } from "./world/history.ts";
import { WorldMembership } from "./world/membership.ts";
import { Players } from "./world/players.ts";

const tickIntervalMs = 50;

type ReceiveEvent = Extract<
  EnetEvent,
  { readonly type: typeof EnetEventType.Receive }
>;

export const runServer = Effect.gen(function* () {
  const transport = yield* Transport;
  const sessions = yield* Sessions;
  const handlers = yield* PacketHandlers;
  const membership = yield* WorldMembership;
  const players = yield* Players;
  const puzzles = yield* Puzzles;
  const snapshots = yield* Snapshots;
  const inactivity = yield* Inactivity;
  const history = yield* WorldHistory;

  const cleanup = Effect.fn("runServer.cleanup")(function* (peer: PeerId) {
    const left = yield* membership.leave(peer);
    if (left) {
      yield* history
        .say(left.world, `* ${decodeText(left.name)} left the world.`)
        .pipe(
          Effect.catch((error) =>
            Effect.logWarning("Leave announce failed", error),
          ),
        );
    }

    yield* players.leave(peer);
    yield* puzzles.forget(peer);
    yield* sessions.disconnect(peer);
    yield* inactivity.disconnect(peer);
  });

  const kick = Effect.fn("runServer.kick")(function* (
    peer: PeerId,
    reason: string,
  ) {
    const address = yield* sessions.addressOf(peer);
    const name = yield* membership.nameOf(peer);
    yield* Effect.logWarning("Kicking peer").pipe(
      Effect.annotateLogs({
        peer,
        reason,
        address: address ?? "unknown",
        name: name ? decodeText(name) : "unknown",
      }),
    );
    yield* cleanup(peer);
    yield* transport
      .disconnect(peer)
      .pipe(Effect.catch((error) => Effect.logWarning("Kick failed", error)));
  });

  const deliver = Effect.fn("runServer.deliver")(function* (
    event: ReceiveEvent,
  ) {
    yield* Effect.catch(
      Effect.gen(function* () {
        const received = yield* sessions.receive(
          event.peer,
          event.channel,
          event.data,
        );
        yield* Option.match(Option.fromNullishOr(received), {
          onNone: () => Effect.void,
          onSome: (packet) =>
            handlers.handle(
              event.peer,
              packet.frame,
              packet.established,
              event.channel,
            ),
        });
      }),
      (error) => Effect.logError("Packet dropped", error),
    );
  });

  const receive = Effect.fn("runServer.receive")(function* (
    event: ReceiveEvent,
  ) {
    const verdict = yield* sessions.admitFrame(event.peer);
    yield* Match.valueTags(verdict, {
      ok: () => deliver(event),
      drop: () =>
        Effect.logDebug("Frame dropped").pipe(
          Effect.annotateLogs("peer", event.peer),
        ),
      kick: () => kick(event.peer, "frame abuse"),
    });
  });

  const onEvent = Effect.fn("runServer.event")(function* (event: EnetEvent) {
    yield* Match.value(event).pipe(
      Match.when({ type: EnetEventType.Connect }, (connect) =>
        Effect.gen(function* () {
          const admitted = yield* sessions.connect(
            connect.peer,
            connect.address,
          );
          if (!admitted) {
            yield* Effect.logWarning("Peer rejected").pipe(
              Effect.annotateLogs({
                peer: connect.peer,
                address: connect.address,
                reason: "per-ip limit",
              }),
            );
            yield* transport
              .disconnect(connect.peer)
              .pipe(
                Effect.catch((error) =>
                  Effect.logWarning("Reject failed", error),
                ),
              );
            return;
          }

          yield* inactivity.connect(connect.peer);
          yield* Effect.logInfo("Peer connected").pipe(
            Effect.annotateLogs("peer", connect.peer),
          );
        }),
      ),
      Match.when({ type: EnetEventType.Disconnect }, (disconnect) =>
        Effect.gen(function* () {
          yield* cleanup(disconnect.peer);
          yield* Effect.logInfo("Peer disconnected").pipe(
            Effect.annotateLogs("peer", disconnect.peer),
          );
        }),
      ),
      Match.when({ type: EnetEventType.Receive }, (packet) => receive(packet)),
      Match.exhaustive,
    );
  });

  let nextTick = yield* Clock.currentTimeMillis;

  return yield* Effect.forever(
    Effect.gen(function* () {
      for (let i = 0; i < 1024; i++) {
        const event = yield* transport.poll;
        if (!event) {
          break;
        }

        yield* onEvent(event);
      }

      const now = yield* Clock.currentTimeMillis;
      if (now >= nextTick) {
        yield* snapshots.tick(now);

        const expired = yield* inactivity.expired(now);
        yield* Effect.forEach(expired, (peer) => kick(peer, "idle"));

        nextTick = now + tickIntervalMs;
      }

      yield* transport.flush;
      yield* Effect.sleep("5 millis");
    }),
  );
});
