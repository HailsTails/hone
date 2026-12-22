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
const mapElementToEnd = (element: JsoncNode): number => element.offset + element.length;

const mapEntryToRange = (request: {
  readonly listed: readonly ListedEntry[];
  readonly element: JsoncNode;
  readonly index: number;
}): TextRange => {
  const { listed, element, index } = request;
  const nextKept = listed.slice(index + 1).find(({ fate }) => fate === "kept");
  if (nextKept !== undefined) {
    return { start: element.offset, end: nextKept.element.offset };
  }
  const previousKept = listed.slice(0, index).findLast(({ fate }) => fate === "kept");
  const first = listed[0]?.element ?? element;
  const start = previousKept === undefined ? first.offset : mapElementToEnd(previousKept.element);
  return { start, end: mapElementToEnd(element) };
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
  readonly root: JsoncNode | undefined;
  readonly key: SettingsListKey;
  readonly entries: readonly string[];
}): readonly TextRange[] => {
  const listed = createListedEntries(request);
  return listed.flatMap(({ element, fate }, index) =>
    fate === "removed" ? [mapEntryToRange({ listed, element, index })] : [],
  );
};

export const settingsListEditor: SettingsListEditor = {
  remove: (request) => {
    const parsed = settingsTree.parse({ source: request.text });
    const root = parsed.outcome === "ok" ? parsed.value : undefined;
    const ranges = [
      ...createRemovedRanges({ root, key: "exclude", entries: request.removals.exclude }),
      ...createRemovedRanges({ root, key: "fixtures", entries: request.removals.fixtures }),
    ];
    return mergeRanges(ranges)
      .toReversed()
      .reduce((text, { start, end }) => `${text.slice(0, start)}${text.slice(end)}`, request.text);
  },
};
