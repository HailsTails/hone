import type { ExcludeEntriesEditor } from "../../application/ports/settings/exclude-entries-editor.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { createDefaultJsoncTreePort, type JsoncNode } from "../content-files/jsonc-parse.ts";
import { repoPathSchema } from "../hone-records-folder/repo-path.ts";

const EXCLUDE_KEY = "exclude";

const settingsTree = createDefaultJsoncTreePort({ trailingCommas: "refused" });

type TextRange = { readonly start: number; readonly end: number };

type ListedEntry = { readonly element: JsoncNode; readonly fate: "removed" | "kept" };

const mapSettingsTreeToExcludeList = (root: JsoncNode | undefined): JsoncNode | undefined =>
  root?.type === "object"
    ? root.children?.find(({ children }) => children?.[0]?.value === EXCLUDE_KEY)?.children?.[1]
    : undefined;

const createListedEntries = (request: {
  readonly text: string;
  readonly entries: readonly RepoPath[];
}): readonly ListedEntry[] => {
  const removed = new Set<string>(request.entries);
  const root = settingsTree.parse({ source: request.text });
  const list = root.outcome === "ok" ? mapSettingsTreeToExcludeList(root.value) : undefined;
  return (list?.children ?? []).map((element) => {
    const entry = repoPathSchema.safeParse(element.value);
    return { element, fate: entry.success && removed.has(entry.data) ? "removed" : "kept" };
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

export const excludeEntriesEditor: ExcludeEntriesEditor = {
  remove: (request) => {
    const listed = createListedEntries(request);
    const ranges = listed.flatMap(({ element, fate }, index) =>
      fate === "removed" ? [mapEntryToRange({ listed, element, index })] : [],
    );
    return mergeRanges(ranges)
      .toReversed()
      .reduce((text, { start, end }) => `${text.slice(0, start)}${text.slice(end)}`, request.text);
  },
};
