import { Context, Effect, Layer } from "effect";
import {
  DialogId,
  DialogResult,
  MSG_TEXT,
  TextKind,
} from "../../../gen/packet.ts";
import { ServerConfig } from "../config.ts";
import type { Frame } from "../protocol/frame.ts";
import { decodeDialog, encodeText } from "../protocol/messages.ts";
import { Puzzles } from "../program/puzzles.ts";
import { Inactivity } from "../session/inactivity.ts";
import {
  Sessions,
  type BroadcastError,
  type SendError,
} from "../session/sessions.ts";
import type { PeerId } from "../transport.ts";
import { WorldHistory } from "../world/history.ts";
import { WorldMembership } from "../world/membership.ts";

const PASSWORD_LENGTH = 8;
const PASSWORD_TEXT_LENGTH = PASSWORD_LENGTH * 2;
const CHAT_LENGTH = 32;
const PROOF_ATTEMPT_LIMIT = 256;

const decodeHex = (text: Uint8Array): Uint8Array | null => {
  if (text.length !== PASSWORD_TEXT_LENGTH) {
    return null;
  }

  const proof = new Uint8Array(PASSWORD_LENGTH);
  for (let i = 0; i < PASSWORD_LENGTH; i++) {
    const pair = String.fromCharCode(text[i * 2]!, text[i * 2 + 1]!);
    if (!/^[0-9a-fA-F]{2}$/.test(pair)) {
      return null;
    }

    proof[i] = Number.parseInt(pair, 16);
  }

  return proof;
};

const chatLine = (name: string, body: Uint8Array): string => {
  let line = "";
  for (const byte of body.subarray(0, CHAT_LENGTH)) {
    line += byte >= 0x20 && byte <= 0x7e ? String.fromCharCode(byte) : " ";
  }

  line = line.replace(/ +$/, "");
  return line.length === 0 ? "" : `${name}: ${line}`;
};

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

      const notice = Effect.fn("DialogHandler.notice")(function* (
        peer: PeerId,
        value: string,
      ) {
        const payload = yield* encodeText(TextKind.NOTICE, value);
        yield* sessions.send(peer, MSG_TEXT, payload);
      });

      const password = Effect.fn("DialogHandler.password")(function* (
        peer: PeerId,
        world: number,
        text: Uint8Array,
      ) {
        const proof = decodeHex(text);
        if (!proof) {
          return;
        }

        if (!(yield* sessions.allowProof(peer))) {
          return yield* notice(peer, "The door takes two proofs a second.");
        }

        yield* inactivity.touch(peer);

        if (!(yield* puzzles.spendAttempt(peer, PROOF_ATTEMPT_LIMIT))) {
          return yield* notice(peer, "This door needs a fresh connection.");
        }

        if (!config.bypassPassword && !(yield* puzzles.verify(peer, proof))) {
          return yield* notice(peer, "The door rejected that password.");
        }

        const flagPayload = yield* encodeText(TextKind.FLAG, config.flag);
        yield* sessions.send(peer, MSG_TEXT, flagPayload);

        const announcePayload = yield* encodeText(
          TextKind.ANNOUNCE,
          "A door opens.\nSomeone stepped through.",
        );
        yield* sessions.broadcastTo(
          (yield* membership.membersOf(world)).filter(
            (other) => other !== peer,
          ),
          MSG_TEXT,
          announcePayload,
        );
      });

      const chat = Effect.fn("DialogHandler.chat")(function* (
        peer: PeerId,
        world: number,
        name: string,
        body: Uint8Array,
      ) {
        if (!(yield* sessions.allowChat(peer))) {
          return yield* notice(peer, "Two messages a second at most.");
        }

        yield* inactivity.touch(peer);

        const line = chatLine(name, body);
        if (line.length === 0) {
          return;
        }

        yield* history.say(world, line);
      });

      const handle = Effect.fn("DialogHandler.handle")(function* (
        peer: PeerId,
        frame: Frame,
      ) {
        const dialog = decodeDialog(frame.payload);
        const member = dialog ? yield* membership.find(peer) : null;
        if (!dialog || !member) {
          return;
        }

        if (dialog.result !== DialogResult.FIRST) {
          return;
        }

        if (dialog.id === DialogId.PASSWORD) {
          yield* password(peer, member.world, dialog.body.value);
          return;
        }

        if (dialog.id === DialogId.FLAG) {
          return;
        }

        const name = yield* membership.nameOf(peer);
        if (!name) {
          return;
        }

        yield* chat(
          peer,
          member.world,
          Buffer.from(name.value).toString(),
          dialog.body.value,
        );
      });

      return { handle };
    }),
  );
}
