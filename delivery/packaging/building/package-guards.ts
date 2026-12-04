import type { Result } from "../../../src/domain/result.ts";
import { caretRangeOf } from "../published-manifest/caret-range.ts";
import { type LockedPackage, lockedDependenciesOf } from "../published-manifest/pnpm-lock.ts";
import type { DependencyRanges } from "../published-manifest/published-manifest.ts";
import type { Bundle, BundledOutput } from "./esbuild-bundler-port.ts";
import { createPackageFailure, mapProblemsToResult } from "./package-failure.ts";
import type { PackageFile } from "./package-file.ts";
import { builtModulePath } from "./package-plan.ts";
import { INSTALL_LOCK_PATH } from "./read-package-source.ts";

export type ShippedText = { readonly path: string; readonly text: string };

const BUILTIN_PREFIX = "node:";

const PAGE_SUFFIX = ".md";

const RELATIVE_LINK = /\]\(([^)\s]+)\)/g;

const CODE_BLOCK = /^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?^ {0,3}\1[ \t]*$/gm;

const CODE_SPAN = /(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)/g;

const PACKAGE_PATH = "/package/";

const PACKAGE_BASE = `file://${PACKAGE_PATH}`;

const NOT_RELATIVE = /^(?:[a-z][a-z0-9+.-]*:|#)/i;

type ExternalImport = "builtin" | "declared" | "undeclared";

const externalImportOf = (request: {
  readonly specifier: string;
  readonly declared: readonly string[];
}): ExternalImport => {
  if (request.specifier.startsWith(BUILTIN_PREFIX)) {
    return "builtin";
  }
  return request.declared.some(
    (name) => request.specifier === name || request.specifier.startsWith(`${name}/`),
  )
    ? "declared"
    : "undeclared";
};

export const undeclaredImportsOf = (request: {
  readonly outputs: readonly BundledOutput[];
  readonly declared: readonly string[];
}): readonly string[] =>
  request.outputs.flatMap((output) =>
    output.externalImports
      .filter(
        (specifier) => externalImportOf({ specifier, declared: request.declared }) === "undeclared",
      )
      .map((specifier) => `${output.path} imports ${specifier}`),
  );

export const bundledPackageCodeOf = (request: {
  readonly packageRoots: readonly string[];
}): readonly string[] => request.packageRoots.map((root) => `${root} is bundled into the package`);

type EntryPlacement = "in-place" | "misplaced";

const entryPlacementOf = (request: {
  readonly entryPoint: string;
  readonly outputs: readonly BundledOutput[];
}): EntryPlacement =>
  request.outputs.some(
    (output) =>
      output.path === builtModulePath({ path: request.entryPoint }) &&
      output.entryPoint === request.entryPoint &&
      output.inputs.includes(request.entryPoint),
  )
    ? "in-place"
    : "misplaced";

export const misplacedEntriesOf = (request: {
  readonly entryPoints: readonly string[];
  readonly outputs: readonly BundledOutput[];
}): readonly string[] =>
  request.entryPoints
    .filter(
      (entryPoint) => entryPlacementOf({ entryPoint, outputs: request.outputs }) === "misplaced",
    )
    .map(
      (entryPoint) =>
        `${entryPoint} is not emitted with its own code at ${builtModulePath({ path: entryPoint })}`,
    );

const rangeProblemOf = (request: {
  readonly name: string;
  readonly range: string;
  readonly locked: readonly LockedPackage[];
}): readonly string[] => {
  const published = `${request.name} is published as ${request.range}`;
  const caret = caretRangeOf({ range: request.range });
  if (caret.outcome === "failed") {
    return [`${published}, which is not a caret range of one release`];
  }
  const held = request.locked.find((locked) => locked.name === request.name);
  if (held === undefined) {
    return [`${published}, but the lock's root importer holds no version of it`];
  }
  return held.version === caret.value.floor
    ? []
    : [`${published}, whose floor is not the locked ${held.version}`];
};

export const unlockedRangesOf = (request: {
  readonly ranges: DependencyRanges;
  readonly locked: readonly LockedPackage[];
}): readonly string[] =>
  Object.entries(request.ranges).flatMap(([name, range]) =>
    rangeProblemOf({ name, range, locked: request.locked }),
  );

const resolvedLink = (request: { readonly page: string; readonly link: string }): string => {
  const pathname = decodeURIComponent(
    new URL(request.link.split("#")[0], `${PACKAGE_BASE}${request.page}`).pathname,
  );
  const inside = pathname.startsWith(PACKAGE_PATH) ? pathname.slice(PACKAGE_PATH.length) : pathname;
  return inside.endsWith("/") ? inside.slice(0, -1) : inside;
};

type LinkTarget = "shipped" | "dead";

const linkTargetOf = (request: {
  readonly target: string;
  readonly paths: readonly string[];
}): LinkTarget =>
  request.paths.some((path) => path === request.target || path.startsWith(`${request.target}/`))
    ? "shipped"
    : "dead";

const mapPageToProse = (request: { readonly text: string }): string =>
  request.text.replace(CODE_BLOCK, "").replace(CODE_SPAN, "");

export const deadLinksOf = (request: {
  readonly files: readonly ShippedText[];
}): readonly string[] => {
  const paths = request.files.map((file) => file.path);
  return request.files
    .filter((file) => file.path.endsWith(PAGE_SUFFIX))
    .flatMap((file) =>
      [...mapPageToProse({ text: file.text }).matchAll(RELATIVE_LINK)]
        .map((match) => match[1])
        .filter((link) => !NOT_RELATIVE.test(link))
        .map((link) => resolvedLink({ page: file.path, link }))
        .filter((target) => linkTargetOf({ target, paths }) === "dead")
        .map((target) => `${file.path} links to ${target}`),
    );
};

const REGEX_SPECIAL = /[.*+?^${}()|[\]\\]/g;

const escapedForPattern = (request: { readonly text: string }): string =>
  request.text.replace(REGEX_SPECIAL, "\\$&");

const versionedTarballPatternOf = (request: { readonly tarballStem: string }): RegExp =>
  new RegExp(`${escapedForPattern({ text: request.tarballStem })}-\\d[^\\s\`/]*?\\.tgz`, "g");

const versionTokenPatternOf = (request: { readonly version: string }): RegExp =>
  new RegExp(
    `(?<![0-9A-Za-z.-])v?${escapedForPattern({ text: request.version })}(?![0-9A-Za-z+-]|\\.\\d)`,
    "g",
  );

export const versionMentionsOf = (request: {
  readonly files: readonly ShippedText[];
  readonly tarballStem: string;
  readonly version: string;
}): readonly string[] => {
  const patterns = [
    versionedTarballPatternOf({ tarballStem: request.tarballStem }),
    versionTokenPatternOf({ version: request.version }),
  ];
  return request.files
    .filter((file) => file.path.endsWith(PAGE_SUFFIX))
    .flatMap((file) =>
      patterns.flatMap((pattern) =>
        [...file.text.matchAll(pattern)].map((match) => `${file.path} names ${match[0]}`),
      ),
    );
};

export const checkBundle = (request: {
  readonly entryPoints: readonly string[];
  readonly declared: readonly string[];
  readonly bundle: Bundle;
}): Result<Bundle, string> => {
  const undeclared = mapProblemsToResult({
    label:
      "bundle: an output imports what is neither a node: builtin, a declared peer nor a declared dependency",
    problems: undeclaredImportsOf({ outputs: request.bundle.outputs, declared: request.declared }),
  });
  if (undeclared.outcome === "failed") {
    return undeclared;
  }
  const carried = mapProblemsToResult({
    label:
      "bundle: an output carries an installed package's code, which the package imports by name instead",
    problems: bundledPackageCodeOf({ packageRoots: request.bundle.packageRoots }),
  });
  if (carried.outcome === "failed") {
    return carried;
  }
  const misplaced = mapProblemsToResult({
    label: "bundle: an entry would not find the install root from its own module",
    problems: misplacedEntriesOf({
      entryPoints: request.entryPoints,
      outputs: request.bundle.outputs,
    }),
  });
  return misplaced.outcome === "failed" ? misplaced : { outcome: "ok", value: request.bundle };
};

export const checkLockedRanges = (request: {
  readonly lock: PackageFile;
  readonly ranges: DependencyRanges;
}): Result<DependencyRanges, string> => {
  const locked = lockedDependenciesOf({
    lockText: request.lock.text,
    dependencies: Object.keys(request.ranges),
  });
  if (locked.outcome === "failed") {
    return createPackageFailure({ label: `read ${request.lock.path}`, detail: locked.error });
  }
  const checked = mapProblemsToResult({
    label: `the published dependency ranges do not start at the versions ${INSTALL_LOCK_PATH} locks`,
    problems: unlockedRangesOf({ ranges: request.ranges, locked: locked.value }),
  });
  return checked.outcome === "failed" ? checked : { outcome: "ok", value: request.ranges };
};
