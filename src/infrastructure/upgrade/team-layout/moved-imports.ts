import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { ReadImportSpecifierSites } from "../../../application/ports/syntax/import-specifier-sites.ts";
import type {
  ImportsRewrittenOf,
  SpecifierRefusal,
} from "../../../application/ports/upgrade/version-one-team-layout.ts";
import { TRAILING_SEPARATORS } from "../../../domain/repository/path-separator.ts";
import { RELATIVE_SPECIFIER } from "../../../domain/repository/relative-specifier.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { ImportSpecifierSite } from "../../../domain/runner/written-import-types.ts";

type Rewrite = { readonly start: number; readonly end: number; readonly text: string };

type ResolutionCandidate = { readonly written: string; readonly onDisk: string };

type TargetForm = { readonly found: RepoPath; readonly candidate: ResolutionCandidate };

type MovedFile = {
  readonly file: RepoPath;
  readonly movedTo: RepoPath;
  readonly folder: RepoPath;
  readonly moved: ReadonlyMap<RepoPath, RepoPath>;
};

const PARENT_SPECIFIER = /^\.\.(\/|$)/;

const ANCHOR = "/";

const CURRENT_FOLDER = ".";

const PARENT_FOLDER = "..";

const RESOLVED_EXTENSIONS: readonly string[] = [".ts", ".tsx", ".d.ts", ".js", ".jsx"];

const SOURCE_FOR_EMITTED: readonly ResolutionCandidate[] = [
  { written: ".js", onDisk: ".ts" },
  { written: ".js", onDisk: ".tsx" },
  { written: ".mjs", onDisk: ".mts" },
  { written: ".cjs", onDisk: ".cts" },
  { written: ".jsx", onDisk: ".tsx" },
];

const RESOLUTION_CANDIDATES: readonly ResolutionCandidate[] = [
  { written: "", onDisk: "" },
  ...RESOLVED_EXTENSIONS.flatMap((extension) => [
    { written: "", onDisk: extension },
    { written: "", onDisk: `/index${extension}` },
  ]),
  ...SOURCE_FOR_EMITTED,
];

const anchored = (path: string): string => `${ANCHOR}${path}`;

const unanchored = (path: string): string =>
  path.slice(ANCHOR.length).replace(TRAILING_SEPARATORS, "");

const targetFormOf = (request: {
  readonly target: string;
  readonly moved: ReadonlyMap<RepoPath, RepoPath>;
}): TargetForm | undefined => {
  const [form] = RESOLUTION_CANDIDATES.filter(({ written }) =>
    request.target.endsWith(written),
  ).flatMap((candidate) => {
    const path = `${request.target.slice(0, request.target.length - candidate.written.length)}${candidate.onDisk}`;
    return [...request.moved.keys()]
      .filter((key) => key === path)
      .map((found) => ({ found, candidate }));
  });
  return form;
};

const writtenTargetOf = (request: {
  readonly to: RepoPath;
  readonly candidate: ResolutionCandidate;
}): string =>
  `${request.to.slice(0, request.to.length - request.candidate.onDisk.length)}${request.candidate.written}`;

const segmentsOf = (path: string): readonly string[] =>
  path.split(ANCHOR).filter((segment) => segment !== "");

const relativeBetween = (request: { readonly from: string; readonly to: string }): string => {
  const from = segmentsOf(request.from);
  const to = segmentsOf(request.to);
  const diverging = from.findIndex((segment, index) => to[index] !== segment);
  const shared = diverging === -1 ? from.length : diverging;
  return [...from.slice(shared).map(() => PARENT_FOLDER), ...to.slice(shared)].join(ANCHOR);
};

const specifierTextOf = (relative: string): string => {
  if (relative === "") return CURRENT_FOLDER;
  return PARENT_SPECIFIER.test(relative) ? relative : `${CURRENT_FOLDER}${ANCHOR}${relative}`;
};

const refusedAt = (request: {
  readonly line: number;
  readonly reason: SpecifierRefusal["reason"];
}): Result<never, SpecifierRefusal> => ({
  outcome: "failed",
  error: { reason: request.reason, line: request.line },
});

const destinationOf = (
  request: MovedFile & { readonly path: PathPort; readonly target: string },
): string | "not-moved" => {
  const form = targetFormOf(request);
  const to = form === undefined ? undefined : request.moved.get(form.found);
  if (form !== undefined && to !== undefined) {
    return writtenTargetOf({ to, candidate: form.candidate });
  }
  const inFolder =
    request.target === request.folder || request.target.startsWith(`${request.folder}${ANCHOR}`);
  return inFolder ? "not-moved" : request.target;
};

const rewriteOf = (
  request: MovedFile & { readonly path: PathPort; readonly site: ImportSpecifierSite },
): Result<readonly Rewrite[], SpecifierRefusal> => {
  const { path, site } = request;
  if (site.site === "computed") {
    return refusedAt({ line: site.line, reason: "specifier-not-literal" });
  }
  if (!RELATIVE_SPECIFIER.test(site.text)) return { outcome: "ok", value: [] };
  const target = unanchored(
    path.join({ segments: [path.directoryOf({ path: anchored(request.file) }), site.text] }),
  );
  const destination = destinationOf({ ...request, target });
  if (destination === "not-moved") {
    return refusedAt({ line: site.line, reason: "target-not-moved" });
  }
  return {
    outcome: "ok",
    value: [
      {
        start: site.start,
        end: site.end,
        text: specifierTextOf(
          relativeBetween({
            from: path.directoryOf({ path: anchored(request.movedTo) }),
            to: destination,
          }),
        ),
      },
    ],
  };
};

const rewrittenText = (request: {
  readonly text: string;
  readonly rewrites: readonly Rewrite[];
}): string =>
  request.rewrites.reduceRight(
    (text, rewrite) => `${text.slice(0, rewrite.start)}${rewrite.text}${text.slice(rewrite.end)}`,
    request.text,
  );

export const createMovedImportsRewrite =
  (options: {
    readonly path: PathPort;
    readonly readSites: ReadImportSpecifierSites;
  }): ImportsRewrittenOf =>
  (request) => {
    const sites = options.readSites({ file: request.file, text: request.text });
    if (sites.outcome === "failed") {
      return { outcome: "failed", error: { reason: "sites-unread", failure: sites.error } };
    }
    const rewrites = sites.value.map((site) => rewriteOf({ ...request, path: options.path, site }));
    const refused = rewrites.find((rewrite) => rewrite.outcome === "failed");
    if (refused?.outcome === "failed") return refused;
    return {
      outcome: "ok",
      value: rewrittenText({
        text: request.text,
        rewrites: rewrites
          .flatMap((rewrite) => (rewrite.outcome === "ok" ? rewrite.value : []))
          .toSorted((left, right) => left.start - right.start),
      }),
    };
  };
