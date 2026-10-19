import {
  Array,
  Context,
  Effect,
  HashSet,
  Layer,
  Match,
  Number,
  Option,
  Ref,
  Schema,
} from "effect";
import type { Chapter, Direction } from "./types.ts";
import { GameError } from "./errors.ts";
import { Ending, Story } from "./story.ts";
import { Board, GameSnapshot } from "./types.ts";

class SessionState extends Schema.Class<SessionState>("SessionState")({
  story: Story,
  at: Schema.Int,
  board: Schema.Option(Board),
  ending: Ending,
}) {}

const isInteger = Schema.is(Schema.Int);
const isBoard = (chapter: Chapter) => chapter.kind === "board";

const boardAt = (story: Story, at: number) =>
  Array.get(story.chapters, at).pipe(
    Option.flatMap((chapter) =>
      chapter.kind === "board"
        ? Option.some(
            new Board({
              ...chapter.board,
              cursor: 0,
              open: [],
              matched: HashSet.empty(),
              moves: 0,
              done: chapter.board.cards.length === 0,
            }),
          )
        : Option.none(),
    ),
  );

const snapshot = (state: SessionState): GameSnapshot => {
  const chapter = Array.get(state.story.chapters, state.at);
  const view = Option.match(chapter, {
    onNone: () => ({ kind: "ending" as const, ending: state.ending }),
    onSome: (chapter) =>
      Match.value(chapter).pipe(
        Match.discriminatorsExhaustive("kind")({
          beat: ({ title, lines }) => ({ kind: "beat" as const, title, lines }),
          board: ({ title, lines }) => ({
            kind: "board" as const,
            title,
            lines,
            board: Option.getOrThrow(state.board),
          }),
        }),
      ),
  });

  return new GameSnapshot({
    view,
    passage: state.at + 1,
    passages: state.story.chapters.length,
    done: Array.countBy(Array.take(state.story.chapters, state.at), isBoard),
    total: Array.countBy(state.story.chapters, isBoard),
  });
};

export class Game extends Context.Service<
  Game,
  {
    readonly start: (story: Story) => Effect.Effect<void, GameError>;
    readonly clear: Effect.Effect<void>;
    readonly snapshot: Effect.Effect<GameSnapshot, GameError>;
    readonly flip: (at: number) => Effect.Effect<boolean>;
    readonly moveCursor: (direction: Direction) => Effect.Effect<void>;
    readonly advance: Effect.Effect<boolean>;
  }
>()("pma/tui/Game") {
  static readonly layer = Layer.effect(
    Game,
    Effect.gen(function* () {
      const session = yield* Ref.make(Option.none<SessionState>());

      const start = Effect.fn("Game.start")(function* (story: Story) {
        const ending = Array.head(Object.values(story.endings));
        if (Option.isNone(ending)) {
          return yield* new GameError({ message: "Story has no ending." });
        }
        yield* Ref.set(
          session,
          Option.some(
            new SessionState({
              story,
              at: 0,
              board: boardAt(story, 0),
              ending: ending.value,
            }),
          ),
        );
      });

      const read = Effect.gen(function* () {
        const state = yield* Ref.get(session);
        if (Option.isNone(state)) {
          return yield* new GameError({
            message: "Choose a story before playing.",
          });
        }

        return snapshot(state.value);
      });

      const flip = Effect.fn("Game.flip")(function* (at: number) {
        return yield* Ref.modify(session, (current) => {
          if (Option.isNone(current)) {
            return [false, current];
          }

          const state = current.value;
          if (Option.isNone(state.board)) {
            return [false, current];
          }

          const board = state.board.value;
          if (
            board.done ||
            !isInteger(at) ||
            at < 0 ||
            at >= board.cards.length ||
            HashSet.has(board.matched, at)
          ) {
            return [false, current];
          }

          const open = board.open.length === 2 ? [] : board.open;
          if (Array.contains(open, at)) {
            return [false, current];
          }

          const turned = Array.append(open, at);
          const [first, second] = turned;

          const paired =
            first !== undefined &&
            second !== undefined &&
            board.cards[first] === board.cards[second];

          const matched = paired
            ? HashSet.add(HashSet.add(board.matched, first), second)
            : board.matched;

          const next = new Board({
            ...board,
            open: paired ? [] : turned,
            matched,
            moves: board.moves + (turned.length === 2 ? 1 : 0),
            done: HashSet.size(matched) === board.cards.length,
          });

          return [
            true,
            Option.some(
              new SessionState({ ...state, board: Option.some(next) }),
            ),
          ];
        });
      });

      const moveCursor = Effect.fn("Game.moveCursor")(function* (
        direction: Direction,
      ) {
        yield* Ref.update(session, (current) => {
          if (Option.isNone(current)) {
            return current;
          }

          const state = current.value;
          if (Option.isNone(state.board) || !state.board.value.cards.length) {
            return current;
          }

          const board = state.board.value;
          const row = Math.floor(board.cursor / board.columns);
          const column = board.cursor % board.columns;
          const [nextRow, nextColumn] = Match.value(direction).pipe(
            Match.when("left", () => [row, column - 1] as const),
            Match.when("right", () => [row, column + 1] as const),
            Match.when("up", () => [row - 1, column] as const),
            Match.when("down", () => [row + 1, column] as const),
            Match.exhaustive,
          );

          const cursor =
            Number.clamp(nextRow, {
              minimum: 0,
              maximum: Math.ceil(board.cards.length / board.columns) - 1,
            }) *
              board.columns +
            Number.clamp(nextColumn, {
              minimum: 0,
              maximum: board.columns - 1,
            });

          if (cursor >= board.cards.length || cursor === board.cursor) {
            return current;
          }

          return Option.some(
            new SessionState({
              ...state,
              board: Option.some(new Board({ ...board, cursor })),
            }),
          );
        });
      });

      const advance = Ref.modify(session, (current) => {
        if (Option.isNone(current)) {
          return [false, current];
        }

        const state = current.value;
        const chapter = Array.get(state.story.chapters, state.at);

        if (
          Option.isNone(chapter) ||
          (chapter.value.kind === "board" &&
            !Option.exists(state.board, (board) => board.done))
        ) {
          return [false, current];
        }

        const at = state.at + 1;
        return [
          true,
          Option.some(
            new SessionState({ ...state, at, board: boardAt(state.story, at) }),
          ),
        ];
      });

      return Game.of({
        start,
        clear: Ref.set(session, Option.none()),
        snapshot: read,
        flip,
        moveCursor,
        advance,
      });
    }),
  );
}
