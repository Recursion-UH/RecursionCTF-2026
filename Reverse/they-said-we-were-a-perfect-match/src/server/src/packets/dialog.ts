import { Context, Effect, Layer, Match } from "effect";
import {
  DialogId,
  DialogResult,
  MSG_TEXT,
  TextKind,
} from "../../../gen/packet.ts";
import { ServerConfig } from "../config.ts";
import type { Frame } from "../protocol/frame.ts";
import { decodeDialog, decodeText, encodeText } from "../protocol/messages.ts";
import { decodeProof } from "../program/puzzle.ts";
import { Puzzles } from "../program/puzzles.ts";
import { Inactivity } from "../session/inactivity.ts";
import {
  Sessions,
  type BroadcastError,
  type SendError,
} from "../session/sessions.ts";
import type { PeerId } from "../transport.ts";
import { chatLine, WorldHistory } from "../world/history.ts";
import { WorldMembership } from "../world/membership.ts";

const PROOF_ATTEMPT_LIMIT = 256;

type DialogAction = (
  peer: PeerId,
  world: number,
  body: Uint8Array,
) => Effect.Effect<void, SendError | BroadcastError>;

export class DialogHandler extends Context.Service<
  DialogHandler,
  {
    readonly handle: (
      peer: PeerId,
      frame: Frame,
    ) => Effect.Effect<void, SendError | BroadcastError>;
  }
>()("@app/DialogHandler") {
  static readonly layer = Layer.effect(
    DialogHandler,
    Effect.gen(function* () {
      const sessions = yield* Sessions;
      const membership = yield* WorldMembership;
      const puzzles = yield* Puzzles;
      const config = yield* ServerConfig;
      const inactivity = yield* Inactivity;
      const history = yield* WorldHistory;

      const prove = Effect.fn("DialogHandler.prove")(function* (
        peer: PeerId,
        world: number,
        proof: Uint8Array,
      ) {
        yield* inactivity.touch(peer);

        if (!(yield* puzzles.spendAttempt(peer, PROOF_ATTEMPT_LIMIT))) {
          return yield* sessions.sendNotice(peer, "This door needs a fresh connection.");
        }

        if (!config.bypassPassword && !(yield* puzzles.verify(peer, proof))) {
          return;
        }

        yield* sessions.sendText(peer, TextKind.FLAG, config.flag);

        const announce = yield* encodeText(TextKind.ANNOUNCE, "A door opens.\nSomeone stepped through.");
        yield* sessions.broadcastTo(
          (yield* membership.membersOf(world)).filter(
            (other) => other !== peer,
          ),
          MSG_TEXT,
          announce,
        );
      });

      const say = Effect.fn("DialogHandler.say")(function* (
        peer: PeerId,
        world: number,
        body: Uint8Array,
      ) {
        yield* inactivity.touch(peer);

        const name = yield* membership.nameOf(peer);
        if (!name) {
          return;
        }

        const line = chatLine(decodeText(name), body);
        if (line.length === 0) {
          return;
        }

        yield* history.say(world, line);
      });

      const password = Effect.fn("DialogHandler.password")(function* (
        peer: PeerId,
        world: number,
        text: Uint8Array,
      ) {
        const proof = decodeProof(text);
        if (!proof) {
          return;
        }

        yield* Match.valueTags(yield* sessions.allowProof(peer), {
          ok: () => prove(peer, world, proof),
          drop: () => Effect.void,
          limited: ({ notice }) => sessions.sendNotice(peer, notice),
        });
      });

      const chat = Effect.fn("DialogHandler.chat")(function* (
        peer: PeerId,
        world: number,
        body: Uint8Array,
      ) {
        yield* Match.valueTags(yield* sessions.allowChat(peer), {
          ok: () => say(peer, world, body),
          drop: () => Effect.void,
          limited: ({ notice }) => sessions.sendNotice(peer, notice),
        });
      });

      const actions: ReadonlyMap<DialogId, DialogAction> = new Map([
        [DialogId.PASSWORD, password],
        [DialogId.CHAT, chat],
      ]);

      const handle = Effect.fn("DialogHandler.handle")(function* (
        peer: PeerId,
        frame: Frame,
      ) {
        const dialog = decodeDialog(frame.payload);
        if (!dialog || dialog.result !== DialogResult.FIRST) {
          return;
        }

        const member = yield* membership.find(peer);
        if (!member) {
          return;
        }

        const action = actions.get(dialog.id);
        if (!action) {
          return;
        }

        yield* action(peer, member.world, dialog.body.value);
      });

      return { handle };
    }),
  );
}
