import { Context, Effect, HashMap, Layer, Option, Ref } from "effect";
import type { PeerId } from "../transport.ts";
import {
  createPuzzle,
  derivePassword,
  verifyProof,
  type Puzzle,
} from "./puzzle.ts";

interface PeerPuzzle {
  readonly puzzle: Puzzle;
  readonly attempts: number;
}

export class Puzzles extends Context.Service<
  Puzzles,
  {
    readonly issue: (peer: PeerId, challenge: bigint) => Effect.Effect<Puzzle>;
    readonly get: (peer: PeerId) => Effect.Effect<Puzzle | null>;
    readonly derive: (peer: PeerId) => Effect.Effect<Buffer | null>;
    readonly verify: (
      peer: PeerId,
      proof: Uint8Array,
    ) => Effect.Effect<boolean>;
    readonly spendAttempt: (
      peer: PeerId,
      limit: number,
    ) => Effect.Effect<boolean>;
    readonly forget: (peer: PeerId) => Effect.Effect<void>;
  }
>()("@app/Puzzles") {
  static readonly layer = Layer.effect(
    Puzzles,
    Effect.gen(function* () {
      const peers = yield* Ref.make(HashMap.empty<PeerId, PeerPuzzle>());

      const issue = Effect.fn("Puzzles.issue")(function* (
        peer: PeerId,
        challenge: bigint,
      ) {
        const puzzle = createPuzzle(challenge);
        yield* Ref.update(peers, HashMap.set(peer, { puzzle, attempts: 0 }));
        return puzzle;
      });

      const get = Effect.fn("Puzzles.get")(function* (peer: PeerId) {
        const state = yield* Ref.get(peers);
        return HashMap.get(state, peer).pipe(
          Option.match({
            onNone: () => null,
            onSome: ({ puzzle }) => puzzle,
          }),
        );
      });

      const derive = Effect.fn("Puzzles.derive")(function* (peer: PeerId) {
        const state = yield* Ref.get(peers);
        return Option.match(HashMap.get(state, peer), {
          onNone: () => null,
          onSome: ({ puzzle }) => derivePassword(puzzle),
        });
      });

      const verify = Effect.fn("Puzzles.verify")(function* (
        peer: PeerId,
        proof: Uint8Array,
      ) {
        const state = yield* Ref.get(peers);
        return Option.match(HashMap.get(state, peer), {
          onNone: () => false,
          onSome: ({ puzzle }) => verifyProof(puzzle, proof),
        });
      });

      const spendAttempt = Effect.fn("Puzzles.spendAttempt")(function* (
        peer: PeerId,
        limit: number,
      ) {
        const spent = yield* Ref.modify(peers, (state) =>
          Option.match(HashMap.get(state, peer), {
            onNone: () => [false, state] as const,
            onSome: ({ puzzle, attempts }) =>
              [
                attempts < limit,
                HashMap.set(state, peer, {
                  puzzle,
                  attempts: Math.min(attempts + 1, limit),
                }),
              ] as const,
          }),
        );
        return spent;
      });

      const forget = Effect.fn("Puzzles.forget")(function* (peer: PeerId) {
        yield* Ref.update(peers, HashMap.remove(peer));
      });

      return { issue, get, derive, verify, spendAttempt, forget };
    }),
  );
}
