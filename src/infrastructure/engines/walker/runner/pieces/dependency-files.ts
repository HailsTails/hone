import { isAlias, isMap, isScalar, isSeq, LineCounter, parseDocument } from "yaml";

import type { Anchor } from "../../../../../domain/finding/anchor.ts";
import type { Result } from "../../../../../domain/result.ts";
import type { PieceFailure } from "../../../../../domain/runner/piece-failure-types.ts";
import {
  createDefaultJsoncTreePort,
  type JsoncSpan,
  type JsoncTree,
} from "../../../../kernel/jsonc-parse.ts";
import { mapFileToFolderScope } from "./source-scope.ts";
import type { WalkerFile } from "./walker-piece.ts";

export const DEPENDENCY_SECTIONS: readonly string[] = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
];

export const PACKAGE_MANIFEST = /(?:^|\/)package\.json$/;
export const PNPM_WORKSPACE = /(?:^|\/)pnpm-workspace\.yaml$/;
export const WORKFLOW =
  /^(?:\.github\/workflows\/.*\.ya?ml|(?<gitlab>\.gitlab-ci\.ya?ml)|azure-pipelines\.ya?ml)$/;

type ReadFile<Content> = Result<Content | undefined, PieceFailure>;

export const dependencySourceOf = (
  request: WalkerFile & {
    readonly accepts: RegExp;
  },
): ReadFile<string> =>
  request.accepts.test(request.file) && mapFileToFolderScope({ file: request.file }) !== "generated"
    ? request.readText()
    : { outcome: "ok", value: undefined };

const jsoncTree = createDefaultJsoncTreePort({ trailingCommas: "refused" });

const unparseableManifest = (file: WalkerFile, detail: string): ReadFile<never> => ({
  outcome: "failed",
  error: { kind: "file-unparseable", file: file.file, detail },
});

type ManifestField = {
  readonly value: unknown;
  readonly anchor: Anchor;
  readonly snippet: string;
  readonly fields: LocatedManifest;
};

type LocatedManifest = ReadonlyMap<string, ManifestField>;

type LineSearch = {
  readonly starts: readonly number[];
  readonly offset: number;
  readonly first: number;
  readonly last: number;
};

const lineIndexOf = (request: LineSearch): number => {
  const { offset, starts, first, last } = request;
  if (first === last) return first;
  const middle = Math.ceil((first + last) / 2);
  return (starts[middle] ?? 0) <= offset
    ? lineIndexOf({ ...request, first: middle })
    : lineIndexOf({ ...request, last: middle - 1 });
};

type ManifestSource = { readonly source: string; readonly starts: readonly number[] };

const propertyAnchor = (offset: number, locations: ManifestSource): Anchor => {
  const { starts } = locations;
  const line = lineIndexOf({ starts, offset, first: 0, last: starts.length - 1 });
  return { line: line + 1, column: offset - (starts[line] ?? 0) };
};

const mapSpanToSourceText = (source: string, token: JsoncSpan): string =>
  source.slice(token.offset, token.offset + token.length);

const mapTreeToValue = (tree: JsoncTree): unknown => {
  switch (tree.kind) {
    case "object":
    case "array":
      return undefined;
    case "null":
      return null;
    case "true":
      return true;
    case "false":
      return false;
    case "string":
    case "number":
      return tree.value;
  }
};

const createLocatedFields = (request: {
  readonly node: JsoncTree | undefined;
  readonly locations: ManifestSource;
}): LocatedManifest => {
  const { node, locations } = request;
  if (node?.kind !== "object") return new Map();
  const { source } = locations;
  return new Map(
    node.properties.map((property): readonly [string, ManifestField] => {
      const keyToken = mapSpanToSourceText(source, property.keySpan);
      return [
        property.key,
        {
          value: mapTreeToValue(property.value),
          anchor: propertyAnchor(property.keySpan.offset, locations),
          snippet:
            property.value.kind === "string"
              ? `${keyToken}: ${mapSpanToSourceText(source, property.value.span)}`
              : keyToken,
          fields: createLocatedFields({ node: property.value, locations }),
        },
      ];
    }),
  );
};

export const locatedPackageManifestOf = (file: WalkerFile): ReadFile<LocatedManifest> => {
  const text = dependencySourceOf({ ...file, accepts: PACKAGE_MANIFEST });
  if (text.outcome === "failed") return text;
  if (text.value === undefined) return { outcome: "ok", value: undefined };
  const source = text.value;
  const parsed = jsoncTree.parse({ source });
  if (parsed.outcome === "failed") return unparseableManifest(file, parsed.error.detail);
  const starts = [
    0,
    ...Array.from(source.matchAll(/\r\n|\r|\n/g), ({ index, 0: ending }) => index + ending.length),
  ];
  return {
    outcome: "ok",
    value: createLocatedFields({ node: parsed.value, locations: { source, starts } }),
  };
};

type LocatedCatalogSpecifier = {
  readonly specifier: string;
  readonly anchor: Anchor;
  readonly snippet: string;
};

export const readPnpmCatalogSpecifiers = (
  file: WalkerFile,
): ReadFile<readonly LocatedCatalogSpecifier[]> => {
  const text = dependencySourceOf({ ...file, accepts: PNPM_WORKSPACE });
  if (text.outcome === "failed") return text;
  if (text.value === undefined) return { outcome: "ok", value: undefined };
  const source = text.value;
  const lines = new LineCounter();
  const document = parseDocument(source, { lineCounter: lines, stringKeys: true });
  const [error] = document.errors;
  if (error !== undefined) return unparseableManifest(file, error.message);

  const resolveNode = (node: unknown): unknown => (isAlias(node) ? node.resolve(document) : node);
  const defaultCatalog = resolveNode(document.get("catalog", true));
  const defaultEntries = isMap(defaultCatalog)
    ? resolveNode(defaultCatalog.get("entries", true))
    : undefined;
  const named = resolveNode(document.get("catalogs", true));
  const catalogs = [
    isMap(defaultEntries) ? defaultEntries : defaultCatalog,
    ...(isMap(named) ? named.items.map((catalogEntry) => catalogEntry.value) : []),
  ];
  const entries = catalogs.flatMap((catalog) => {
    const map = resolveNode(catalog);
    return isMap(map) ? map.items : [];
  });

  return {
    outcome: "ok",
    value: [...new Set(entries)].flatMap(({ key, value: declaration }) => {
      const version = resolveNode(declaration);
      if (
        !isScalar(key) ||
        typeof key.value !== "string" ||
        !key.range ||
        !isScalar(version) ||
        typeof version.value !== "string" ||
        !version.range
      )
        return [];
      const { line, col } = lines.linePos(key.range[0]);
      const nameToken = source.slice(key.range[0], key.range[1]);
      const versionToken = source.slice(version.range[0], version.range[1]);
      return [
        {
          specifier: version.value,
          anchor: { line, column: col - 1 },
          snippet: `${nameToken}: ${versionToken}`,
        },
      ];
    }),
  };
};

export const readPnpmWorkspacePackages = (file: WalkerFile): ReadFile<readonly string[]> => {
  const text = dependencySourceOf({ ...file, accepts: PNPM_WORKSPACE });
  if (text.outcome === "failed") return text;
  if (text.value === undefined) return { outcome: "ok", value: undefined };
  const document = parseDocument(text.value);
  const [error] = document.errors;
  if (error !== undefined) return unparseableManifest(file, error.message);
  const packages = document.get("packages", true);
  return {
    outcome: "ok",
    value: isSeq(packages)
      ? packages.items.flatMap((entry) =>
          isScalar(entry) && typeof entry.value === "string" ? [entry.value] : [],
        )
      : [],
  };
};
