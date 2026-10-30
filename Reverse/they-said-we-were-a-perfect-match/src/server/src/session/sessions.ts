import { randomBytes } from "node:crypto";
import { Context, Effect, Layer } from "effect";
import {
  MSG_SESSION,
  MSG_TEXT,
  NET_CHANNEL_RELIABLE,
  NET_CHANNEL_SNAPSHOT,
  TextKind,
  type SessionMessage,
} from "../../../gen/packet.ts";
import { ServerConfig } from "../config.ts";
import {
  decodeFrame,
  encodeFrame,
  type Frame,
  type FrameError,
} from "../protocol/frame.ts";
import type { SessionKeys } from "../protocol/hello.ts";
import {
  encodeSession,
  encodeText,
  packetName,
  type CodecError,
} from "../protocol/messages.ts";
import { Transport, type PeerId, type TransportError } from "../transport.ts";
import { BroadcastError, SessionError } from "./errors.ts";
import { RateLimits, type Admit, type Guard } from "./rate-limits.ts";
import { SessionRegistry } from "./registry.ts";

export type { BroadcastError, SessionError } from "./errors.ts";
export type SendError = CodecError | FrameError | SessionError | TransportError;

const DROP: Guard = { _tag: "drop" };

const logPacket = (
  direction: "in" | "out",
  peer: PeerId,
  channel: number,
  frame: Pick<Frame, "type" | "sequence">,
  bytes: number,
) =>
  Effect.logDebug(`Packet ${direction}`).pipe(
    Effect.annotateLogs({
      peer,
      channel,
      type: frame.type,
      name: packetName(frame.type),
      sequence: frame.sequence,
      bytes,
    }),
  );

export class Sessions extends Context.Service<
  Sessions,
  {
    readonly connect: (peer: PeerId, address: string) => Effect.Effect<boolean>;
    readonly disconnect: (peer: PeerId) => Effect.Effect<void>;
    readonly receive: (
      peer: PeerId,
      channel: number,
      packet: Buffer,
    ) => Effect.Effect<
      { readonly frame: Frame; readonly established: boolean } | null,
      FrameError
    >;
    readonly establish: (
      peer: PeerId,
      message: SessionMessage,
      keys: SessionKeys,
    ) => Effect.Effect<
      void,
      CodecError | FrameError | SessionError | TransportError
    >;
    readonly send: (
      peer: PeerId,
      type: number,
      payload: Uint8Array,
    ) => Effect.Effect<void, SendError>;
    readonly sendUnreliable: (
      peer: PeerId,
      type: number,
      payload: Uint8Array,
    ) => Effect.Effect<void, SendError>;
    readonly sendText: (
      peer: PeerId,
      kind: TextKind,
      value: string,
    ) => Effect.Effect<void, SendError>;
    readonly sendNotice: (
      peer: PeerId,
      value: string,
    ) => Effect.Effect<void, SendError>;
    readonly broadcast: (
      type: number,
      payload: Uint8Array,
    ) => Effect.Effect<void, SendError | BroadcastError>;
    readonly broadcastTo: (
      peers: Iterable<PeerId>,
      type: number,
      payload: Uint8Array,
    ) => Effect.Effect<void, SendError | BroadcastError>;
    readonly allowBrowse: (peer: PeerId) => Effect.Effect<Guard>;
    readonly allowWant: (peer: PeerId) => Effect.Effect<Guard>;
    readonly allowInput: (peer: PeerId) => Effect.Effect<Guard>;
    readonly allowProof: (peer: PeerId) => Effect.Effect<Guard>;
    readonly allowChat: (peer: PeerId) => Effect.Effect<Guard>;
    readonly allowEdit: (peer: PeerId) => Effect.Effect<Guard>;
    readonly admitFrame: (peer: PeerId) => Effect.Effect<Admit>;
    readonly addressOf: (peer: PeerId) => Effect.Effect<string | null>;
    readonly establishedPeers: Effect.Effect<readonly PeerId[]>;
  }
>()("@app/Sessions") {
  static readonly layer = Layer.effect(
    Sessions,
    Effect.gen(function* () {
      const transport = yield* Transport;
      const registry = yield* SessionRegistry;
      const limits = yield* RateLimits;
      const config = yield* ServerConfig;

      const connect = Effect.fn("Sessions.connect")(function* (
        peer: PeerId,
        rawAddress: string,
      ) {
        const address = rawAddress.replace(/^::ffff:/, "");
        if ((yield* registry.countOnAddress(address)) >= config.maxPerIp) {
          return false;
        }

        yield* registry.create(peer, address);
        yield* limits.connect(peer);
        return true;
      });

      const disconnect = Effect.fn("Sessions.disconnect")(function* (
        peer: PeerId,
      ) {
        yield* registry.remove(peer);
        yield* limits.disconnect(peer);
      });

      const receive = Effect.fn("Sessions.receive")(function* (
        id: PeerId,
        channel: number,
        packet: Buffer,
      ) {
        if (
          channel !== NET_CHANNEL_RELIABLE &&
          channel !== NET_CHANNEL_SNAPSHOT
        ) {
          return null;
        }

        const context = yield* registry.receiveKeys(id);
        if (!context || (channel === NET_CHANNEL_SNAPSHOT && !context.keys)) {
          return null;
        }

        const frame = yield* decodeFrame(packet, context.keys, channel);
        if (!frame) {
          return null;
        }

        const accepted = yield* registry.acceptInbound(
          id,
          channel,
          frame.sequence,
        );
        if (!accepted) {
          return null;
        }

        yield* logPacket("in", id, channel, frame, packet.length);
        return { frame, established: accepted.established };
      });

      const establish = Effect.fn("Sessions.establish")(function* (
        id: PeerId,
        message: SessionMessage,
        keys: SessionKeys,
      ) {
        const nextSequence = yield* registry.prepareEstablish(id);
        if (nextSequence === null) {
          return;
        }

        const packet = yield* encodeFrame(
          {
            type: MSG_SESSION,
            sequence: nextSequence,
            payload: yield* encodeSession(message),
          },
          randomBytes(12),
          null,
          NET_CHANNEL_RELIABLE,
        );

        yield* transport.send(id, NET_CHANNEL_RELIABLE, packet);
        yield* registry.commitEstablish(id, nextSequence, keys);
        yield* logPacket(
          "out",
          id,
          NET_CHANNEL_RELIABLE,
          { type: MSG_SESSION, sequence: nextSequence },
          packet.length,
        );
      });

      const sendOn = Effect.fn("Sessions.sendOn")(function* (
        id: PeerId,
        channel: number,
        type: number,
        payload: Uint8Array,
      ) {
        const reservation = yield* registry.reserveOutbound(id, channel);
        if (!reservation) {
          return yield* new SessionError({
            message: "Session is not established",
          });
        }

        const packet = yield* encodeFrame(
          { type, sequence: reservation.sequence, payload },
          randomBytes(12),
          {
            encryption: reservation.keys.encS2c,
            mac: reservation.keys.macS2c,
          },
          channel,
        );

        yield* transport.send(id, channel, packet);
        yield* registry.commitOutbound(id, channel, reservation.sequence);
        yield* logPacket(
          "out",
          id,
          channel,
          { type, sequence: reservation.sequence },
          packet.length,
        );
      });

      const send = Effect.fn("Sessions.send")(function* (
        id: PeerId,
        type: number,
        payload: Uint8Array,
      ) {
        yield* sendOn(id, NET_CHANNEL_RELIABLE, type, payload);
      });

      const sendUnreliable = Effect.fn("Sessions.sendUnreliable")(function* (
        id: PeerId,
        type: number,
        payload: Uint8Array,
      ) {
        yield* sendOn(id, NET_CHANNEL_SNAPSHOT, type, payload);
      });

      const sendText = Effect.fn("Sessions.sendText")(function* (
        id: PeerId,
        kind: TextKind,
        value: string,
      ) {
        yield* send(id, MSG_TEXT, yield* encodeText(kind, value));
      });

      const sendNotice = Effect.fn("Sessions.sendNotice")(function* (
        id: PeerId,
        value: string,
      ) {
        yield* sendText(id, TextKind.NOTICE, value);
      });

      const broadcastTo = Effect.fn("Sessions.broadcastTo")(function* (
        targets: Iterable<PeerId>,
        type: number,
        payload: Uint8Array,
      ) {
        const results = yield* Effect.forEach(targets, (target) =>
          send(target, type, payload).pipe(
            Effect.as(null),
            Effect.orElseSucceed((error) => ({
              peer: target,
              tag: error._tag,
            })),
          ),
        );
        const failed = results.flatMap((result) => (result ? [result] : []));

        if (failed.length > 0) {
          return yield* new BroadcastError({
            peers: failed.map((failure) => failure.peer),
            message: `Broadcast failed for ${failed
              .map((failure) => `${failure.peer} (${failure.tag})`)
              .join(", ")}`,
          });
        }
      });

      const broadcast = Effect.fn("Sessions.broadcast")(function* (
        type: number,
        payload: Uint8Array,
      ) {
        yield* broadcastTo(yield* registry.establishedPeers, type, payload);
      });

      const allowBrowse = Effect.fn("Sessions.allowBrowse")(function* (
        id: PeerId,
      ) {
        if (!(yield* registry.isEstablished(id))) {
          return DROP;
        }

        return yield* limits.allowBrowse(id);
      });

      const allowWant = Effect.fn("Sessions.allowWant")(function* (id: PeerId) {
        if (!(yield* registry.isEstablished(id))) {
          return DROP;
        }

        return yield* limits.allowWant(id);
      });

      const allowInput = Effect.fn("Sessions.allowInput")(function* (
        id: PeerId,
      ) {
        if (!(yield* registry.isEstablished(id))) {
          return DROP;
        }

        return yield* limits.allowInput(id);
      });

      const allowProof = Effect.fn("Sessions.allowProof")(function* (
        id: PeerId,
      ) {
        if (!(yield* registry.isEstablished(id))) {
          return DROP;
        }

        return yield* limits.allowProof(id);
      });

      const allowChat = Effect.fn("Sessions.allowChat")(function* (id: PeerId) {
        if (!(yield* registry.isEstablished(id))) {
          return DROP;
        }

        return yield* limits.allowChat(id);
      });

      const allowEdit = Effect.fn("Sessions.allowEdit")(function* (id: PeerId) {
        if (!(yield* registry.isEstablished(id))) {
          return DROP;
        }

        return yield* limits.allowEdit(id);
      });

      const admitFrame = Effect.fn("Sessions.admitFrame")(function* (
        id: PeerId,
      ) {
        return yield* limits.admitFrame(id);
      });

      const addressOf = Effect.fn("Sessions.addressOf")(function* (id: PeerId) {
        return yield* registry.addressOf(id);
      });

      const establishedPeers = registry.establishedPeers;

      return {
        connect,
        disconnect,
        receive,
        establish,
        send,
        sendUnreliable,
        sendText,
        sendNotice,
        broadcast,
        broadcastTo,
        allowBrowse,
        allowWant,
        allowInput,
        allowProof,
        allowChat,
        allowEdit,
        admitFrame,
        addressOf,
        establishedPeers,
      };
    }),
  );
}
