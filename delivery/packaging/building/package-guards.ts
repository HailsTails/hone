import { mapTextToPattern } from "../../../src/domain/pattern-text.ts";
import { mapSpecifierToPackageListing } from "../../../src/domain/runner/package-listing.ts";
import type { LockedPackage } from "../published-manifest/pnpm-lock.ts";
import type { DependencyPins } from "../published-manifest/published-manifest.ts";
import type {
  DeadLink,
  MisplacedEntry,
  PinLockProblem,
  UndeclaredImport,
  VersionMention,
} from "./build-failure.ts";
import type { BundledOutput } from "./esbuild-bundler-port.ts";
import { builtModulePath } from "./package-plan.ts";

export type ShippedText = { readonly path: string; readonly text: string };

const BUILTIN_PREFIX = "node:";

const PAGE_SUFFIX = ".md";

const RELATIVE_LINK = /\]\(([^)\s]+)\)/g;

const CODE_BLOCK =
  /^ {0,3}(?<fence>(?<mark>[`~])\k<mark>{2,})(?:(?<=`)[^`\n]*|(?<=~)[^\n]*)$(?:\n[\s\S]*?^ {0,3}\k<fence>\k<mark>*[ \t]*$|[\s\S]*(?![\s\S]))/gm;

const CODE_SPAN = /(?<!`)(`+)(?!`)(?:(?!\n[ \t]*\n)[\s\S])*?(?<!`)\1(?!`)/g;

const PACKAGE_PATH = "/package/";

const PACKAGE_BASE = `file://${PACKAGE_PATH}`;

const NOT_RELATIVE = /^(?:[a-z][a-z0-9+.-]*:|#)/i;

type ExternalImport = "builtin" | "declared" | "undeclared";

const mapSpecifierToExternalImport = (request: {
  readonly specifier: string;
  readonly declared: readonly string[];
}): ExternalImport => {
  if (request.specifier.startsWith(BUILTIN_PREFIX)) {
    return "builtin";
  }
  return mapSpecifierToPackageListing({
    specifier: request.specifier,
    packageNames: request.declared,
  }) === "listed"
    ? "declared"
    : "undeclared";
};

export const listUndeclaredImports = (request: {
  readonly outputs: readonly BundledOutput[];
  readonly declared: readonly string[];
}): readonly UndeclaredImport[] =>
  request.outputs.flatMap((output) =>
    output.externalImports
      .filter(
        (specifier) =>
          mapSpecifierToExternalImport({ specifier, declared: request.declared }) === "undeclared",
      )
      .map((specifier) => ({ output: output.path, specifier })),
  );

type EntryPlacement = "in-place" | "misplaced";

const mapEntryToPlacement = (request: {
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

export const listMisplacedEntries = (request: {
  readonly entryPoints: readonly string[];
  readonly outputs: readonly BundledOutput[];
}): readonly MisplacedEntry[] =>
  request.entryPoints
    .filter(
      (entryPoint) => mapEntryToPlacement({ entryPoint, outputs: request.outputs }) === "misplaced",
    )
    .map((entryPoint) => ({ entryPoint, built: builtModulePath({ path: entryPoint }) }));

const mapPinToLockProblems = (request: {
  readonly name: string;
  readonly pin: string;
  readonly locked: readonly LockedPackage[];
}): readonly PinLockProblem[] => {
  const { name, pin } = request;
  const held = request.locked.find((locked) => locked.name === name);
  if (held === undefined) {
    return [{ kind: "pin-unheld", name, pin }];
  }
  return held.version === pin ? [] : [{ kind: "pin-not-locked", name, pin, locked: held.version }];
};

export const mapPinsToLockProblems = (request: {
  readonly pins: DependencyPins;
  readonly locked: readonly LockedPackage[];
}): readonly PinLockProblem[] =>
  Object.entries(request.pins).flatMap(([name, pin]) =>
    mapPinToLockProblems({ name, pin, locked: request.locked }),
  );

const mapLinkToPath = (request: { readonly page: string; readonly link: string }): string => {
  const pathname = decodeURIComponent(
    new URL(request.link, `${PACKAGE_BASE}${request.page}`).pathname,
  );
  const inside = pathname.startsWith(PACKAGE_PATH) ? pathname.slice(PACKAGE_PATH.length) : pathname;
  return inside.endsWith("/") ? inside.slice(0, -1) : inside;
};

type LinkTarget = "shipped" | "dead";

const mapPathToLinkTarget = (request: {
  readonly target: string;
  readonly paths: readonly string[];
}): LinkTarget =>
  request.paths.some((path) => path === request.target || path.startsWith(`${request.target}/`))
    ? "shipped"
    : "dead";

export const listUnshippedTargets = (request: {
  readonly targets: Readonly<Record<string, string>>;
  readonly paths: readonly string[];
}): readonly string[] =>
  Object.values(request.targets).filter(
    (target) => mapPathToLinkTarget({ target, paths: request.paths }) === "dead",
  );

const mapPageToProse = (request: { readonly text: string }): string =>
  request.text.replace(CODE_BLOCK, "").replace(CODE_SPAN, "");

export const listDeadLinks = (request: {
  readonly pages: readonly ShippedText[];
  readonly paths: readonly string[];
}): readonly DeadLink[] =>
  request.pages
    .filter((file) => file.path.endsWith(PAGE_SUFFIX))
    .flatMap((file) =>
      [...mapPageToProse({ text: file.text }).matchAll(RELATIVE_LINK)]
        .flatMap(([, link]) => (link === undefined ? [] : [link]))
        .filter((link) => !NOT_RELATIVE.test(link))
        .map((link) => mapLinkToPath({ page: file.path, link }))
        .filter((target) => mapPathToLinkTarget({ target, paths: request.paths }) === "dead")
        .map((target) => ({ page: file.path, target })),
    );

const createVersionedTarballPattern = (request: { readonly tarballStem: string }): RegExp =>
  new RegExp(`${mapTextToPattern(request.tarballStem)}-\\d[^\\s\`/]*?\\.tgz`, "g");

const createVersionTokenPattern = (request: { readonly version: string }): RegExp =>
  new RegExp(
    `(?<![0-9A-Za-z.-])v?${mapTextToPattern(request.version)}(?![0-9A-Za-z+-]|\\.\\d)`,
    "g",
  );

export const listVersionMentions = (request: {
  readonly files: readonly ShippedText[];
  readonly tarballStem: string;
  readonly version: string;
}): readonly VersionMention[] => {
  const patterns = [
    createVersionedTarballPattern({ tarballStem: request.tarballStem }),
    createVersionTokenPattern({ version: request.version }),
  ];
  return request.files
    .filter((file) => file.path.endsWith(PAGE_SUFFIX))
    .flatMap((file) =>
      patterns.flatMap((pattern) =>
        [...file.text.matchAll(pattern)].map((match) => ({ file: file.path, mention: match[0] })),
      ),
    );
};
