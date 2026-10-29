import { createRequire } from "node:module";
import { Context, Effect, Layer, Schema } from "effect";
import { ServerConfig } from "./config.ts";

const maxPeers = 1024;

export const PeerId = Schema.Int.pipe(Schema.brand("PeerId"));
export type PeerId = typeof PeerId.Type;

export const EnetEventType = {
  Connect: 1,
  Disconnect: 2,
  Receive: 3,
} as const;

export type EnetEvent =
  | {
      readonly type: typeof EnetEventType.Connect;
      readonly peer: PeerId;
      readonly address: string;
    }
  | { readonly type: typeof EnetEventType.Disconnect; readonly peer: PeerId }
  | {
      readonly type: typeof EnetEventType.Receive;
      readonly peer: PeerId;
      readonly channel: number;
      readonly data: Buffer;
    };

interface NativeEnet {
  open(port: number, peers: number): object;
  close(host: object): void;
  service(host: object): EnetEvent | null;
  send(host: object, peer: number, channel: number, data: Buffer): void;
  disconnect(host: object, peer: number): void;
  flush(host: object): void;
}

export class TransportError extends Schema.TaggedError<
  TransportError,
  { readonly brand: unique symbol }
>()("TransportError", {
  error: Schema.Defect(),
}) {}

export class Transport extends Context.Service<
  Transport,
  {
    readonly poll: Effect.Effect<EnetEvent | null, TransportError>;
    readonly send: (
      peer: PeerId,
      channel: number,
      data: Buffer,
    ) => Effect.Effect<void, TransportError>;
    readonly flush: Effect.Effect<void, TransportError>;
    readonly disconnect: (peer: PeerId) => Effect.Effect<void, TransportError>;
  }
>()("@app/Transport") {
  static readonly layer = Layer.effect(
    Transport,
    Effect.gen(function* () {
      const { port } = yield* ServerConfig;
      const native = yield* Effect.sync(
        () =>
          createRequire(import.meta.url)(
            "../build/Release/enet_addon.node",
          ) as NativeEnet,
      );

      const host = yield* Effect.acquireRelease(
        Effect.try({
          try: () => native.open(port, maxPeers),
          catch: failure,
        }).pipe(Effect.orDie),
        (host) => Effect.sync(() => native.close(host)),
      );

      const poll = Effect.try({
        try: () => native.service(host),
        catch: failure,
      }).pipe(Effect.withSpan("Transport.poll"));

      const send = Effect.fn("Transport.send")(
        (peer: PeerId, channel: number, data: Buffer) =>
          Effect.try({
            try: () => native.send(host, peer, channel, data),
            catch: failure,
          }),
      );

      const flush = Effect.try({
        try: () => native.flush(host),
        catch: failure,
      }).pipe(Effect.withSpan("Transport.flush"));

      const disconnect = Effect.fn("Transport.disconnect")((peer: PeerId) =>
        Effect.try({
          try: () => native.disconnect(host, peer),
          catch: failure,
        }),
      );

      return { poll, send, flush, disconnect };
    }),
  );
}

function failure(error: unknown) {
  return new TransportError({ error });
}
