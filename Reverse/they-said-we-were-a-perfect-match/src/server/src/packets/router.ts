import { Context, Effect, Layer } from "effect";
import {
  MSG_BROWSER,
  MSG_DIALOG,
  MSG_EDIT,
  MSG_HELLO,
  MSG_INPUT,
  MSG_SPAWN,
  MSG_UNSPAWN,
  MSG_WANT,
  NET_CHANNEL_RELIABLE,
  NET_CHANNEL_SNAPSHOT,
} from "../../../gen/packet.ts";
import type { Frame } from "../protocol/frame.ts";
import type { PeerId } from "../transport.ts";
import { BrowseHandler } from "./browse.ts";
import { DialogHandler } from "./dialog.ts";
import { EditHandler } from "./edit.ts";
import type { PacketError } from "./errors.ts";
import { HelloHandler } from "./hello.ts";
import { InputHandler } from "./input.ts";
import { SpawnHandler } from "./spawn.ts";
import { WantHandler } from "./want.ts";

type Handler = (peer: PeerId, frame: Frame) => Effect.Effect<void, PacketError>;

interface Route {
  readonly handle: Handler;
  readonly unreliable: boolean;
}

export class PacketHandlers extends Context.Service<
  PacketHandlers,
  {
    readonly handle: (
      peer: PeerId,
      frame: Frame,
      established: boolean,
      channel?: number,
    ) => Effect.Effect<void, PacketError>;
  }
>()("@app/PacketHandlers") {
  static readonly layer = Layer.effect(
    PacketHandlers,
    Effect.gen(function* () {
      const hello = yield* HelloHandler;
      const browse = yield* BrowseHandler;
      const spawn = yield* SpawnHandler;
      const input = yield* InputHandler;
      const want = yield* WantHandler;
      const dialog = yield* DialogHandler;
      const edit = yield* EditHandler;

      const handshakeRoutes: ReadonlyMap<number, Route> = new Map([
        [MSG_HELLO, { handle: hello.handle, unreliable: false }],
      ]);
      const establishedRoutes: ReadonlyMap<number, Route> = new Map([
        [MSG_BROWSER, { handle: browse.handle, unreliable: false }],
        [MSG_SPAWN, { handle: spawn.spawn, unreliable: false }],
        [MSG_UNSPAWN, { handle: spawn.unspawn, unreliable: false }],
        [MSG_INPUT, { handle: input.handle, unreliable: true }],
        [MSG_WANT, { handle: want.handle, unreliable: false }],
        [MSG_DIALOG, { handle: dialog.handle, unreliable: false }],
        [MSG_EDIT, { handle: edit.handle, unreliable: false }],
      ]);

      const handle = Effect.fn("PacketHandlers.handle")(function* (
        peer: PeerId,
        frame: Frame,
        established: boolean,
        channel: number = NET_CHANNEL_RELIABLE,
      ) {
        const route = (established ? establishedRoutes : handshakeRoutes).get(
          frame.type,
        );
        if (!route) {
          return;
        }

        const expected = route.unreliable
          ? NET_CHANNEL_SNAPSHOT
          : NET_CHANNEL_RELIABLE;
        if (channel !== expected) {
          return;
        }

        yield* route.handle(peer, frame);
      });

      return { handle };
    }),
  );
}
