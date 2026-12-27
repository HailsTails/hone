import type {
  SettingsListEditor,
  SettingsListRemovals,
} from "../../application/ports/settings/settings-list-editor.ts";
import { repoPathSchema } from "../hone-records-folder/repo-path.ts";
import {
  createDefaultJsoncTreePort,
  type JsoncSpan,
  type JsoncTree,
} from "../kernel/jsonc-parse.ts";

const settingsTree = createDefaultJsoncTreePort({ trailingCommas: "refused" });

type TextRange = { readonly start: number; readonly end: number };

type ListedEntry = { readonly element: JsoncSpan; readonly fate: "removed" | "kept" };

type ListedEntries = { readonly listed: readonly ListedEntry[] };

const findPropertyValue = (request: {
  readonly holder: JsoncTree | undefined;
  readonly key: string;
}): JsoncTree | undefined =>
  request.holder?.kind === "object"
    ? request.holder.properties.find(({ key }) => key === request.key)?.value
    : undefined;

const findListElements = (request: {
  readonly holder: JsoncTree | undefined;
  readonly key: string;
}): readonly JsoncTree[] => {
  const list = findPropertyValue(request);
  return list?.kind === "array" ? list.elements : [];
};

const mapElementsToTexts = (elements: readonly JsoncTree[]): readonly string[] =>
  elements.flatMap((element) => (element.kind === "string" ? [element.value] : []));

const createListedEntries = (request: {
  readonly elements: readonly JsoncTree[];
  readonly removed: ReadonlySet<string>;
}): ListedEntries => ({
  listed: request.elements.map((element) => ({
    element: element.span,
    fate: element.kind === "string" && request.removed.has(element.value) ? "removed" : "kept",
  })),
});

const createListedExcludes = (request: {
  readonly root: JsoncTree | undefined;
  readonly exclude: SettingsListRemovals["exclude"];
}): ListedEntries => {
  const removed = new Set<string>(request.exclude);
  const elements = findListElements({ holder: request.root, key: "exclude" });
  return createListedEntries({
    elements,
    removed: new Set(
      mapElementsToTexts(elements).filter((written) => {
        const entry = repoPathSchema.safeParse(written);
        return entry.success && removed.has(entry.data);
      }),
    ),
  });
};

const createListedFixtures = (request: {
  readonly root: JsoncTree | undefined;
  readonly fixtures: SettingsListRemovals["fixtures"];
}): readonly ListedEntries[] => {
  const elements = findListElements({ holder: request.root, key: "fixtures" });
  const mapFoldersToRemoved = (folders: readonly string[]): ReadonlySet<string> =>
    new Set(
      request.fixtures
        .filter((removal) => removal.folders.some((folder) => folders.includes(folder)))
        .map(({ name }) => name),
    );
  return [
    createListedEntries({ elements, removed: mapFoldersToRemoved(["."]) }),
    ...elements.map((holder) =>
      createListedEntries({
        elements: findListElements({ holder, key: "names" }),
        removed: mapFoldersToRemoved(
          mapElementsToTexts(findListElements({ holder, key: "folders" })),
        ),
      }),
    ),
  ];
};

const ENTRY_LINE_END = /^[ \t]*,?[ \t]*(?:\/\/[^\n]*|\/\*[^\n]*?\*\/)?[ \t]*(?:\r?\n|$)/u;

const COMMA_AFTER_ENTRY = /^[ \t]*,/u;

type EntryLine =
  | { readonly sits: "own-line"; readonly range: TextRange }
  | { readonly sits: "shared-line" };

const mapElementToEnd = (element: JsoncSpan): number => element.offset + element.length;

const mapElementToLineEnd = (request: {
  readonly text: string;
  readonly element: JsoncSpan;
}): number => {
  const newline = request.text.indexOf("\n", mapElementToEnd(request.element));
  return newline === -1 ? request.text.length : newline;
};

const createEntryLine = (request: {
  readonly text: string;
  readonly element: JsoncSpan;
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
  readonly element: JsoncSpan;
}): readonly TextRange[] => {
  const end = mapElementToEnd(request.element);
  const comma = COMMA_AFTER_ENTRY.exec(request.text.slice(end));
  return comma === null ? [] : [{ start: end + comma[0].length - 1, end: end + comma[0].length }];
};

const mapEntryToRanges = (request: {
  readonly text: string;
  readonly listed: readonly ListedEntry[];
  readonly element: JsoncSpan;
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

const mapListedEntriesToRanges = (
  request: ListedEntries & { readonly text: string },
): readonly TextRange[] =>
  request.listed.flatMap(({ element, fate }, index) =>
    fate === "removed" ? mapEntryToRanges({ ...request, element, index }) : [],
  );

export const settingsListEditor: SettingsListEditor = {
  remove: ({ text, removals }) => {
    const parsed = settingsTree.parse({ source: text });
    const root = parsed.outcome === "ok" ? parsed.value : undefined;
    const ranges = [
      createListedExcludes({ root, exclude: removals.exclude }),
      ...createListedFixtures({ root, fixtures: removals.fixtures }),
    ].flatMap(({ listed }) => mapListedEntriesToRanges({ text, listed }));
    return mergeRanges(ranges)
      .toReversed()
      .reduce((edited, { start, end }) => `${edited.slice(0, start)}${edited.slice(end)}`, text);
  },
};
