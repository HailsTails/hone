import type { AddedLine } from "../../domain/repository/history-commit.ts";

const HUNK_HEADER = /^@@ -\d+(?:,\d+)? \+(?<start>\d+)(?:,(?<added>\d+))? @@/;

const LINE_BREAK = "\n";

const ADDED_MARK = "+";

export const mapPatchToAddedLines = (request: {
  readonly stdout: string;
}): readonly AddedLine[] => {
  const lines = request.stdout.split(LINE_BREAK);
  const hunks = lines.flatMap((line, index) => {
    const header = HUNK_HEADER.exec(line)?.groups;
    return header?.["start"] === undefined
      ? []
      : [{ index, start: Number(header["start"]), added: Number(header["added"] ?? "1") }];
  });
  return hunks.flatMap(({ index, start, added }, order) =>
    lines
      .slice(index + 1, hunks.at(order + 1)?.index)
      .filter((line) => line.startsWith(ADDED_MARK))
      .slice(0, added)
      .map((line, offset) => ({ line: start + offset, text: line.slice(ADDED_MARK.length) })),
  );
};
