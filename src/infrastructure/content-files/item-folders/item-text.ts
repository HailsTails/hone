import type { ItemFileText } from "../../../application/ports/upgrade/version-one-team-layout.ts";
import type { Result } from "../../../domain/result.ts";
import { FACTS_EXTENSION, PAGE_EXTENSION } from "./item-identity.ts";

export type ItemPage = { readonly title: string; readonly prose: string };

export type PageRefusal =
  | { readonly kind: "facts-in-page" }
  | { readonly kind: "malformed"; readonly detail: string };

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
}): PageRefusal | undefined => {
  const scan = request.lines.reduce<Scan>(mapLineToScan, { open: undefined, languages: [] });
  if (scan.open !== undefined) {
    return { kind: "malformed", detail: "has a fenced block that is never closed" };
  }
  return scan.languages.includes(FACTS_LANGUAGE) ? { kind: "facts-in-page" } : undefined;
};

export const mapTextToItemPage = (request: {
  readonly text: string;
}): Result<ItemPage, PageRefusal> => {
  const lines = request.text.split(LINE_BREAK);
  const titleAt = lines.findIndex((line) => line.trim().length > 0);
  const title = TITLE_LINE.exec(lines[titleAt] ?? "")?.groups?.title;
  if (title === undefined) {
    return {
      outcome: "failed",
      error: { kind: "malformed", detail: "does not start with a title line, # <title>" },
    };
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

const OPENING_FENCE = "```json";

const CLOSING_FENCE = "```";

export const mapFactsPageToItemFileTexts = (request: {
  readonly text: string;
}): Result<readonly ItemFileText[], string> => {
  const lines = request.text.split(LINE_BREAK);
  const opening = lines.indexOf(OPENING_FENCE);
  const closing = lines.indexOf(CLOSING_FENCE, opening + 1);
  if (opening === -1 || closing === -1) {
    return { outcome: "failed", error: "holds no closed json block of facts" };
  }
  const [title, ...between] = lines.slice(0, opening).filter((line) => line.trim().length > 0);
  if (title === undefined || TITLE_LINE.exec(title) === null || between.length > 0) {
    return {
      outcome: "failed",
      error: "holds more than its title line above its json block of facts",
    };
  }
  const prose = lines
    .slice(closing + 1)
    .join("\n")
    .trim();
  return {
    outcome: "ok",
    value: [
      {
        extension: PAGE_EXTENSION,
        text: prose.length === 0 ? `${title}\n` : `${title}\n\n${prose}\n`,
      },
      { extension: FACTS_EXTENSION, text: `${lines.slice(opening + 1, closing).join("\n")}\n` },
    ],
  };
};
