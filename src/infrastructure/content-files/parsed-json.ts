import type { ParserText } from "../../domain/report/parser-text.ts";
import type { Result } from "../../domain/result.ts";

export const mapTextToJson = (request: {
  readonly text: string;
}): Result<unknown, ParserText<"json">> => {
  try {
    const parsed: unknown = JSON.parse(request.text);
    return { outcome: "ok", value: parsed };
  } catch (thrown) {
    return {
      outcome: "failed",
      error: {
        kind: "parser-text",
        parser: "json",
        text: thrown instanceof Error ? thrown.message : String(thrown),
      },
    };
  }
};
