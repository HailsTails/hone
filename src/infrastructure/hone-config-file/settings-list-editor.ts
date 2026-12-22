import type {
  SettingsListEditor,
  SettingsListRemovals,
} from "../../application/ports/settings/settings-list-editor.ts";
import { createDefaultJsoncTreePort, type JsoncNode } from "../content-files/jsonc-parse.ts";
import { repoPathSchema } from "../hone-records-folder/repo-path.ts";

type SettingsListKey = keyof SettingsListRemovals;

const settingsTree = createDefaultJsoncTreePort({ trailingCommas: "refused" });

type TextRange = { readonly start: number; readonly end: number };

type ListedEntry = { readonly element: JsoncNode; readonly fate: "removed" | "kept" };

const ENTRY_TEXT_READERS: Readonly<
  Record<SettingsListKey, (written: unknown) => string | undefined>
> = {
  exclude: (written) => {
    const entry = repoPathSchema.safeParse(written);
    return entry.success ? entry.data : undefined;
  },
  fixtures: (written) => (typeof written === "string" ? written : undefined),
};

const mapSettingsTreeToList = (request: {
  readonly root: JsoncNode | undefined;
  readonly key: SettingsListKey;
}): JsoncNode | undefined =>
  request.root?.type === "object"
    ? request.root.children?.find(({ children }) => children?.[0]?.value === request.key)
        ?.children?.[1]
    : undefined;

const createListedEntries = (request: {
  readonly root: JsoncNode | undefined;
  readonly key: SettingsListKey;
  readonly entries: readonly string[];
}): readonly ListedEntry[] => {
  const removed = new Set<string>(request.entries);
  const readEntryText = ENTRY_TEXT_READERS[request.key];
  const list = mapSettingsTreeToList(request);
  return (list?.children ?? []).map((element) => {
    const entry = readEntryText(element.value);
    return { element, fate: entry !== undefined && removed.has(entry) ? "removed" : "kept" };
  });
};
const ENTRY_LINE_END = /^[ \t]*,?[ \t]*(?:\/\/[^\n]*|\/\*[^\n]*?\*\/)?[ \t]*(?:\r?\n|$)/u;

const COMMA_AFTER_ENTRY = /^[ \t]*,/u;

type EntryLine =
  | { readonly sits: "own-line"; readonly range: TextRange }
  | { readonly sits: "shared-line" };

const mapElementToEnd = (element: JsoncNode): number => element.offset + element.length;

const mapElementToLineEnd = (request: {
  readonly text: string;
  readonly element: JsoncNode;
}): number => {
  const newline = request.text.indexOf("\n", mapElementToEnd(request.element));
  return newline === -1 ? request.text.length : newline;
};

const createEntryLine = (request: {
  readonly text: string;
  readonly element: JsoncNode;
}): EntryLine => {
  const { text, element } = request;
  const lineStart = text.lastIndexOf("\n", element.offset - 1) + 1;
  const after = ENTRY_LINE_END.exec(text.slice(mapElementToEnd(element)));
  return text.slice(lineStart, element.offset).trim() === "" && after !== null
    ? {
        sits: "own-line",
        range: { start: lineStart, end: mapElementToEnd(element) + after[0].length },
      }
    : { sits: "shared-line" };
};

const createCommaRange = (request: {
  readonly text: string;
  readonly element: JsoncNode;
}): readonly TextRange[] => {
  const end = mapElementToEnd(request.element);
  const comma = COMMA_AFTER_ENTRY.exec(request.text.slice(end));
  return comma === null ? [] : [{ start: end + comma[0].length - 1, end: end + comma[0].length }];
};

const mapEntryToRanges = (request: {
  readonly text: string;
  readonly listed: readonly ListedEntry[];
  readonly element: JsoncNode;
  readonly index: number;
}): readonly TextRange[] => {
  const { text, listed, element, index } = request;
  const nextKept = listed.slice(index + 1).find(({ fate }) => fate === "kept");
  const previousKept = listed.slice(0, index).findLast(({ fate }) => fate === "kept");
  const line = createEntryLine({ text, element });
  if (line.sits === "own-line") {
    return nextKept === undefined && previousKept !== undefined
      ? [...createCommaRange({ text, element: previousKept.element }), line.range]
      : [line.range];
  }
  if (nextKept !== undefined) {
    return [
      {
        start: element.offset,
        end: Math.min(nextKept.element.offset, mapElementToLineEnd({ text, element })),
      },
    ];
  }
  const first = listed[0]?.element ?? element;
  const start = previousKept === undefined ? first.offset : mapElementToEnd(previousKept.element);
  return [{ start, end: mapElementToEnd(element) }];
};

const mergeRanges = (ranges: readonly TextRange[]): readonly TextRange[] =>
  ranges
    .toSorted((left, right) => left.start - right.start)
    .reduce<readonly TextRange[]>((merged, range) => {
      const last = merged.at(-1);
      return last !== undefined && range.start <= last.end
        ? [...merged.slice(0, -1), { start: last.start, end: Math.max(last.end, range.end) }]
        : [...merged, range];
    }, []);

const createRemovedRanges = (request: {
  readonly text: string;
  readonly root: JsoncNode | undefined;
  readonly key: SettingsListKey;
  readonly entries: readonly string[];
}): readonly TextRange[] => {
  const listed = createListedEntries(request);
  return listed.flatMap(({ element, fate }, index) =>
    fate === "removed" ? mapEntryToRanges({ text: request.text, listed, element, index }) : [],
  );
};

export const settingsListEditor: SettingsListEditor = {
  remove: (request) => {
    const parsed = settingsTree.parse({ source: request.text });
    const root = parsed.outcome === "ok" ? parsed.value : undefined;
    const ranges = [
      ...createRemovedRanges({
        text: request.text,
        root,
        key: "exclude",
        entries: request.removals.exclude,
      }),
      ...createRemovedRanges({
        text: request.text,
        root,
        key: "fixtures",
        entries: request.removals.fixtures,
      }),
    ];
    return mergeRanges(ranges)
      .toReversed()
      .reduce((text, { start, end }) => `${text.slice(0, start)}${text.slice(end)}`, request.text);
  },
};
