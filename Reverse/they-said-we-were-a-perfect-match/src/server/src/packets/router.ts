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

      const handshakeHandlers: ReadonlyMap<number, Handler> = new Map([
        [MSG_HELLO, hello.handle],
      ]);
      const establishedHandlers: ReadonlyMap<number, Handler> = new Map([
        [MSG_BROWSER, browse.handle],
        [MSG_SPAWN, spawn.spawn],
        [MSG_UNSPAWN, spawn.unspawn],
        [MSG_INPUT, input.handle],
        [MSG_WANT, want.handle],
        [MSG_DIALOG, dialog.handle],
        [MSG_EDIT, edit.handle],
      ]);

      const handle = Effect.fn("PacketHandlers.handle")(function* (
        peer: PeerId,
        frame: Frame,
        established: boolean,
        channel: number = NET_CHANNEL_RELIABLE,
      ) {
        const handler = (
          established ? establishedHandlers : handshakeHandlers
        ).get(frame.type);
        if (!handler) {
          return;
        }

        if ((channel === NET_CHANNEL_RELIABLE) === (frame.type === MSG_INPUT)) {
          return;
        }

        yield* handler(peer, frame);
      });

      return { handle };
    }),
  );
}
