import type { ItemFileText } from "../../../application/ports/upgrade/version-one-team-layout.ts";
import { LINE_BREAK } from "../../../domain/line-break.ts";
import type { Result } from "../../../domain/result.ts";
import { FACTS_EXTENSION, PAGE_EXTENSION } from "./item-identity.ts";

export { LINE_BREAK };

export type ItemTexts = { readonly page: string; readonly facts: string };

export type ItemPage = { readonly title: string; readonly prose: string };

export type PageRefusal =
  | { readonly kind: "facts-in-page" }
  | { readonly kind: "malformed"; readonly detail: string };

type OpenFence = { readonly language: string; readonly opening: number };

type FencedBlock = OpenFence & { readonly closing: number };

type Scan = { readonly open: OpenFence | undefined; readonly blocks: readonly FencedBlock[] };

export const mapTitleToAnchor = (request: { readonly title: string }): string =>
  request.title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s/g, "-");

const TITLE_LINE = /^# (?<title>\S.*)$/;

const FENCE_LINE = /^```(?<language>[A-Za-z0-9_-]*)(?: +\S+)?\s*$/;

const FACTS_LANGUAGE = "json";

export const mapLinesToBody = (request: { readonly lines: readonly string[] }): string => {
  const { lines } = request;
  const first = lines.findIndex((line) => line.trim().length > 0);
  const last = lines.findLastIndex((line) => line.trim().length > 0);
  return first === -1 ? "" : lines.slice(first, last + 1).join("\n");
};

const FACTS_INDENT = 2;

type NumberedLine = { readonly line: string; readonly at: number };

const mapLineToScan = (scan: Scan, { line, at }: NumberedLine): Scan => {
  const fence = FENCE_LINE.exec(line);
  if (fence === null) {
    return scan;
  }
  return scan.open === undefined
    ? { open: { language: fence.groups?.["language"] ?? "", opening: at }, blocks: scan.blocks }
    : { open: undefined, blocks: [...scan.blocks, { ...scan.open, closing: at }] };
};

export const mapLinesToScan = (request: { readonly lines: readonly string[] }): Scan =>
  request.lines
    .map((line, at): NumberedLine => ({ line, at }))
    .reduce<Scan>(mapLineToScan, { open: undefined, blocks: [] });

const mapLinesToFenceRefusal = (request: {
  readonly lines: readonly string[];
}): PageRefusal | undefined => {
  const scan = mapLinesToScan(request);
  if (scan.open !== undefined) {
    return { kind: "malformed", detail: "has a fenced block that is never closed" };
  }
  return scan.blocks.some(({ language }) => language === FACTS_LANGUAGE)
    ? { kind: "facts-in-page" }
    : undefined;
};

export const mapTextToItemPage = (request: {
  readonly text: string;
}): Result<ItemPage, PageRefusal> => {
  const lines = request.text.split(LINE_BREAK);
  const titleAt = lines.findIndex((line) => line.trim().length > 0);
  const title = TITLE_LINE.exec(lines[titleAt] ?? "")?.groups?.["title"];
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
          prose: mapLinesToBody({ lines: lines.slice(titleAt + 1) }),
        },
      }
    : { outcome: "failed", error: refusal };
};

export const createFactsText = (request: { readonly facts: unknown }): string =>
  `${JSON.stringify(request.facts, null, FACTS_INDENT)}\n`;

export const createItemFileTexts = (request: {
  readonly title: string;
  readonly facts: unknown;
}): readonly ItemFileText[] => [
  { extension: PAGE_EXTENSION, text: `# ${request.title}\n` },
  { extension: FACTS_EXTENSION, text: createFactsText(request) },
];

export const mapFactsPageToItemTexts = (request: {
  readonly text: string;
}): Result<ItemTexts, string> => {
  const lines = request.text.split(LINE_BREAK);
  const facts = mapLinesToScan({ lines }).blocks.find(
    ({ language }) => language === FACTS_LANGUAGE,
  );
  if (facts === undefined) {
    return { outcome: "failed", error: "holds no closed json block of facts" };
  }
  const { opening, closing } = facts;
  const [title, ...between] = lines.slice(0, opening).filter((line) => line.trim().length > 0);
  if (title === undefined || TITLE_LINE.exec(title) === null || between.length > 0) {
    return {
      outcome: "failed",
      error: "holds more than its title line above its json block of facts",
    };
  }
  const prose = mapLinesToBody({ lines: lines.slice(closing + 1) });
  return {
    outcome: "ok",
    value: {
      page: prose.length === 0 ? `${title}\n` : `${title}\n\n${prose}\n`,
      facts: `${lines.slice(opening + 1, closing).join("\n")}\n`,
    },
  };
};
