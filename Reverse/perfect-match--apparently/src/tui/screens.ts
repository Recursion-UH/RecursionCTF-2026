import { Array, HashSet, Match, Schema } from "effect";
import type { Board, GameSnapshot } from "./types.ts";
import { Story } from "./story.ts";
import { Tone } from "./types.ts";

const Status = { status: Schema.String, tone: Tone };
export const AppState = Schema.Union([
  Schema.Struct({
    ...Status,
    screen: Schema.Literal("library"),
    archives: Schema.Array(Schema.String),
    cursor: Schema.Int,
  }),
  Schema.Struct({
    ...Status,
    screen: Schema.Literal("lock"),
    name: Schema.String,
    bytes: Schema.instanceOf(Buffer),
  }),
  Schema.Struct({
    ...Status,
    screen: Schema.Literal("title"),
    name: Schema.String,
    story: Story,
  }),
  Schema.Struct({ ...Status, screen: Schema.Literal("story"), story: Story }),
]);
export type AppState = typeof AppState.Type;

const ScreenModel = Schema.Struct({
  location: Schema.String,
  panel: Schema.String,
  body: Schema.String,
  hint: Schema.String,
});
export type ScreenModel = typeof ScreenModel.Type;

const body = (...lines: string[]) => lines.join("\n");
const CELL_WIDTH = 10;

const boardLines = (board: Board) => {
  const cells = Array.map(board.cards, (card, i) => {
    const matched = HashSet.has(board.matched, i);
    const label = (board.faceUp(i) ? card : "......").padEnd(6);
    const cursor = i === board.cursor ? ">" : " ";
    const frame = matched ? `(${label})` : `[${label}]`;
    return `${cursor}${frame}`.padEnd(CELL_WIDTH);
  });
  return [
    ...Array.flatMap(Array.chunksOf(cells, board.columns), (row) => [
      row.join(""),
      "",
    ]),
    `${board.pairsFound} / ${board.pairsTotal} pairs remembered    ${board.moves} attempts`,
  ];
};

export const screenModel = (
  state: Exclude<AppState, { screen: "story" }>,
): ScreenModel =>
  Match.value(state).pipe(
    Match.discriminatorsExhaustive("screen")({
      library: (state) => {
        const rows = state.archives.length
          ? state.archives.map(
              (name, i) =>
                ` ${i === state.cursor ? ">" : " "}  ${String(i + 1).padStart(2, "0")}   ${name}`,
            )
          : [
              "No story files here yet.",
              "Place your .pak files beside pma, then press R.",
            ];
        return {
          location: "Choose a Story",
          panel: "Your stories",
          body: body(
            "",
            "Some things come back in pairs.",
            "A story told in photographs, and the spaces between them.",
            "",
            ...rows,
            "",
            `Available stories: ${state.archives.length}`,
          ),
          hint: "Up/Down  Choose    Enter  Open    R  Rescan    Q  Quit",
        };
      },
      lock: (state) => ({
        location: "Locked Story",
        panel: state.name,
        body: body(
          "",
          "There is more to this story.",
          "Use the license supplied with this chapter to read on.",
          "",
          "Type the path to your .lic file below.",
        ),
        hint: "Enter  Unlock    Esc  Stories",
      }),
      title: (state) => ({
        location: "Before You Begin",
        panel: state.story.title,
        body: body(
          "",
          state.story.subtitle,
          "",
          "Read a little. Turn a card. Find what belongs together.",
          "",
          "Arrow keys move between photographs.",
          "Space turns one over. Match every pair to read on.",
          "",
          "Progress lasts until you return to the story list.",
          "",
          `Story file: ${state.name}`,
        ),
        hint: "Enter  Begin    Esc  Stories    Q  Quit",
      }),
    }),
  );

export const storyModel = ({
  view,
  done,
  total,
  passage,
  passages,
}: GameSnapshot): ScreenModel =>
  Match.value(view).pipe(
    Match.discriminatorsExhaustive("kind")({
      ending: ({ ending }) => ({
        location: "The End",
        panel: ending.title,
        body: body(
          "",
          ...ending.lines,
          ...(ending.reward ? ["", `  ${ending.reward}`] : []),
          "",
          `${done} / ${total} memories complete`,
        ),
        hint: "M  Stories    Q  Quit",
      }),
      board: (view) => ({
        location: `Memory ${done + 1} / ${total}   ·   Passage ${passage} / ${passages}`,
        panel: view.title,
        body: body("", ...view.lines, "", ...boardLines(view.board)),
        hint: view.board.done
          ? "All pairs found.    Space  Read on    M  Stories    Q  Quit"
          : "Arrows  Move    Space  Turn card    M  Stories    Q  Quit",
      }),
      beat: (view) => ({
        location: `Passage ${passage} / ${passages}`,
        panel: view.title,
        body: body("", ...view.lines.flatMap((line) => [line, ""])),
        hint: "Space  Read on    M  Stories    Q  Quit",
      }),
    }),
  );
