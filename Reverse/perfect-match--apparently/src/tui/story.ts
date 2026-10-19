import { Effect, Schema } from "effect";

const Lines = Schema.Array(Schema.String);
const HexColor = Schema.String.check(
  Schema.isBetweenLength(7, 7),
  Schema.isPattern(/^#[0-9a-f]{6}$/i),
);

export class BoardData extends Schema.Class<BoardData>("BoardData")({
  cards: Lines,
  columns: Schema.Int.check(Schema.isGreaterThan(0)),
}) {}

const Chapter = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal("beat"),
    title: Schema.String,
    lines: Lines,
  }),
  Schema.Struct({
    kind: Schema.Literal("board"),
    title: Schema.String,
    lines: Lines,
    board: BoardData,
  }),
]);

export type Chapter = typeof Chapter.Type;

export class Ending extends Schema.Class<Ending>("Ending")({
  title: Schema.String,
  lines: Lines,
  reward: Schema.optionalKey(Schema.String),
}) {}

export class Ambience extends Schema.Class<Ambience>("Ambience")({
  accent: HexColor,
  background: HexColor,
  paper: HexColor,
  border: HexColor,
}) {}

export class Story extends Schema.Class<Story>("Story")({
  title: Schema.String,
  subtitle: Schema.String,
  ambience: Schema.optionalKey(Ambience),
  chapters: Schema.Array(Chapter),
  endings: Schema.Record(Schema.String, Ending).check(
    Schema.isMinProperties(1),
  ),
}) {}

export const parseStory = Effect.fn("parseStory")(
  Schema.decodeUnknownEffect(Schema.fromJsonString(Story)),
);
