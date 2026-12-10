import type { AddedLine } from "../../domain/repository/history-commit.ts";

const HUNK_HEADER = /^@@ -\d+(?:,(?<removed>\d+))? \+(?<start>\d+)(?:,(?<added>\d+))? @@/;

const LINE_BREAK = "\n";

const ADDED_MARK = "+";

const REMOVED_MARK = "-";

type HunkReading =
  | { readonly within: "header" }
  | {
      readonly within: "hunk";
      readonly removedLeft: number;
      readonly addedLeft: number;
      readonly nextLine: number;
    };

type PatchReading = { readonly reading: HunkReading; readonly added: readonly AddedLine[] };

const mapHeaderToHunk = (line: string): HunkReading => {
  const header = HUNK_HEADER.exec(line)?.groups;
  return header?.start === undefined
    ? { within: "header" }
    : {
        within: "hunk",
        removedLeft: Number(header.removed ?? "1"),
        addedLeft: Number(header.added ?? "1"),
        nextLine: Number(header.start),
      };
};

const mapLineToReading = (reading: PatchReading, line: string): PatchReading => {
  const hunk = reading.reading;
  if (hunk.within === "header" || (hunk.removedLeft === 0 && hunk.addedLeft === 0)) {
    return { reading: mapHeaderToHunk(line), added: reading.added };
  }
  if (line.startsWith(REMOVED_MARK) && hunk.removedLeft > 0) {
    return { reading: { ...hunk, removedLeft: hunk.removedLeft - 1 }, added: reading.added };
  }
  if (line.startsWith(ADDED_MARK) && hunk.addedLeft > 0) {
    return {
      reading: { ...hunk, addedLeft: hunk.addedLeft - 1, nextLine: hunk.nextLine + 1 },
      added: [...reading.added, { line: hunk.nextLine, text: line.slice(ADDED_MARK.length) }],
    };
  }
  return reading;
};

export const mapPatchToAddedLines = (request: { readonly stdout: string }): readonly AddedLine[] =>
  request.stdout
    .split(LINE_BREAK)
    .reduce<PatchReading>(mapLineToReading, { reading: { within: "header" }, added: [] }).added;
