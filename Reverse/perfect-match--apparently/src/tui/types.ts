import { Array, HashSet, Schema } from "effect";
import { BoardData, Ending } from "./story.ts";

export type { Ambience, BoardData, Chapter, Ending, Story } from "./story.ts";

export const Tone = Schema.Literals(["info", "good", "warn", "bad"]);
export type Tone = typeof Tone.Type;

export const Direction = Schema.Literals(["left", "right", "up", "down"]);
export type Direction = typeof Direction.Type;

export class Board extends Schema.Class<Board>("Board")({
  ...BoardData.fields,
  cursor: Schema.Int,
  open: Schema.Array(Schema.Int),
  matched: Schema.HashSet(Schema.Int),
  moves: Schema.Int,
  done: Schema.Boolean,
}) {
  faceUp(at: number) {
    return HashSet.has(this.matched, at) || Array.contains(this.open, at);
  }

  get pairsFound() {
    return HashSet.size(this.matched) / 2;
  }

  get pairsTotal() {
    return this.cards.length / 2;
  }
}

export const GameView = Schema.Union([
  Schema.Struct({ kind: Schema.Literal("ending"), ending: Ending }),
  Schema.Struct({
    kind: Schema.Literal("board"),
    title: Schema.String,
    lines: Schema.Array(Schema.String),
    board: Board,
  }),
  Schema.Struct({
    kind: Schema.Literal("beat"),
    title: Schema.String,
    lines: Schema.Array(Schema.String),
  }),
]);
export type GameView = typeof GameView.Type;

export class GameSnapshot extends Schema.Class<GameSnapshot>("GameSnapshot")({
  view: GameView,
  passage: Schema.Int,
  passages: Schema.Int,
  done: Schema.Int,
  total: Schema.Int,
}) {}

export class PakEntry extends Schema.Class<PakEntry>("PakEntry")({
  name: Schema.String,
  offset: Schema.Int,
  size: Schema.Int,
}) {}

export class PakSeal extends Schema.Class<PakSeal>("PakSeal")({
  product: Schema.Int,
  revision: Schema.Int,
  reqMask: Schema.Int,
  edition: Schema.Int,
}) {}
