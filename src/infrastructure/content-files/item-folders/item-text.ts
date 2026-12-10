import type { ItemFileText } from "../../../application/ports/upgrade/version-one-team-layout.ts";
import type { Result } from "../../../domain/result.ts";
import { FACTS_EXTENSION, PAGE_EXTENSION } from "./item-identity.ts";

export type ItemPage = { readonly title: string; readonly prose: string };

type OpenFence = { readonly language: string };

type Scan = { readonly open: OpenFence | undefined; readonly languages: readonly string[] };

const TITLE_LINE = /^# (?<title>\S.*)$/;

const FENCE_LINE = /^```(?<language>[A-Za-z0-9_-]*)\s*$/;

const FACTS_LANGUAGE = "json";

const LINE_BREAK = /\r?\n/;

const FACTS_INDENT = 2;

const mapLineToScan = (scan: Scan, line: string): Scan => {
  const fence = FENCE_LINE.exec(line);
  if (fence === null) {
    return scan;
  }
  return scan.open === undefined
    ? { open: { language: fence.groups?.language ?? "" }, languages: scan.languages }
    : { open: undefined, languages: [...scan.languages, scan.open.language] };
};

const mapLinesToFenceRefusal = (request: {
  readonly lines: readonly string[];
}): string | undefined => {
  const scan = request.lines.reduce<Scan>(mapLineToScan, { open: undefined, languages: [] });
  if (scan.open !== undefined) {
    return "has a fenced block that is never closed";
  }
  return scan.languages.includes(FACTS_LANGUAGE)
    ? `holds a fenced json block; an item's facts sit in its ${FACTS_EXTENSION} file beside it`
    : undefined;
};

export const mapTextToItemPage = (request: { readonly text: string }): Result<ItemPage, string> => {
  const lines = request.text.split(LINE_BREAK);
  const titleAt = lines.findIndex((line) => line.trim().length > 0);
  const title = TITLE_LINE.exec(lines[titleAt] ?? "")?.groups?.title;
  if (title === undefined) {
    return { outcome: "failed", error: "does not start with a title line, # <title>" };
  }
  const refusal = mapLinesToFenceRefusal({ lines });
  return refusal === undefined
    ? {
        outcome: "ok",
        value: {
          title: title.trim(),
          prose: lines
            .slice(titleAt + 1)
            .join("\n")
            .trim(),
        },
      }
    : { outcome: "failed", error: refusal };
};

export const createItemFileTexts = (request: {
  readonly title: string;
  readonly facts: unknown;
}): readonly ItemFileText[] => [
  { extension: PAGE_EXTENSION, text: `# ${request.title}\n` },
  { extension: FACTS_EXTENSION, text: `${JSON.stringify(request.facts, null, FACTS_INDENT)}\n` },
];
