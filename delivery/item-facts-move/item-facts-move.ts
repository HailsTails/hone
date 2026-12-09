import type { Result } from "../../src/domain/result.ts";

export type MovedItem = { readonly page: string; readonly facts: string };

const OPENING_FENCE = "```json";

const CLOSING_FENCE = "```";

const LINE_BREAK = /\r?\n/;

export const mapPageToMovedItem = (request: {
  readonly text: string;
}): Result<MovedItem, string> => {
  const lines = request.text.split(LINE_BREAK);
  const opening = lines.indexOf(OPENING_FENCE);
  const closing = lines.indexOf(CLOSING_FENCE, opening + 1);
  if (opening === -1 || closing === -1) {
    return { outcome: "failed", error: "holds no closed json block" };
  }
  const [title, ...between] = lines.slice(0, opening).filter((line) => line.trim().length > 0);
  if (title === undefined || !title.startsWith("# ") || between.length > 0) {
    return { outcome: "failed", error: "holds more than a title above its json block" };
  }
  const prose = lines
    .slice(closing + 1)
    .join("\n")
    .trim();
  return {
    outcome: "ok",
    value: {
      page: prose.length === 0 ? `${title}\n` : `${title}\n\n${prose}\n`,
      facts: `${lines.slice(opening + 1, closing).join("\n")}\n`,
    },
  };
};
