import {
  type FailureFieldsTable,
  mapFailureToFields,
} from "../../src/infrastructure/printed-report/load-failures/failure-fields-table.ts";
import type { BuildFailure, BuildFileStep, PinLockProblem } from "./building/build-failure.ts";
import {
  type LockFault,
  type LockVersionProblem,
  SUPPORTED_LOCKFILE_VERSION,
} from "./published-manifest/pnpm-lock.ts";

const LOCK_VERSION_PROBLEM_TEXTS: Readonly<Record<LockVersionProblem, string>> = {
  empty: "an empty version",
  flow: "a flow value",
  link: "a link: value",
  file: "a file: value",
  workspace: "a workspace: value",
  alias: "an alias",
  "not-semver": "a version that is not semver",
};

const LOCK_FAULT_FIELDS: FailureFieldsTable<LockFault, unknown> = {
  "double-quoted-key": ({ failure }) => [
    `the lock holds a double-quoted key, which this reader does not read: ${failure.line}`,
  ],
  "lockfile-version-missing": () => [
    `the lock's lockfileVersion is missing, which is not the supported ${SUPPORTED_LOCKFILE_VERSION}`,
  ],
  "lockfile-version-unsupported": ({ failure }) => [
    `the lock's lockfileVersion is ${failure.found}, which is not the supported ${SUPPORTED_LOCKFILE_VERSION}`,
  ],
  "importers-missing": () => ["the lock holds no importers section"],
  "root-importer-missing": () => ["the lock holds no importer for the repository root"],
  "dependency-unlocked": ({ failure }) => [
    `core depends on ${failure.name}, which the lock does not hold`,
  ],
  "version-unreadable": ({ failure }) => [
    `the root importer holds ${LOCK_VERSION_PROBLEM_TEXTS[failure.problem]} for ${failure.name}${failure.value === "" ? "" : `: ${failure.value}`}`,
  ],
};

export const mapLockFaultToText = (request: { readonly failure: LockFault }): string =>
  mapFailureToFields({ table: LOCK_FAULT_FIELDS, wording: request }).join(" ");

const MANIFEST_LABELS: Readonly<Record<"development" | "published", string>> = {
  development: "package.json",
  published: "publish manifest",
};

const FILE_STEP_LABELS: Readonly<Record<BuildFileStep, string>> = {
  read: "read",
  write: "write",
  "create-folder": "create the folder of",
  clear: "clear",
  list: "list",
  stage: "stage",
  remove: "remove",
};

const mapPinLockProblemToText = (problem: PinLockProblem): string => {
  const pinned = `${problem.name} is pinned to ${problem.pin}`;
  switch (problem.kind) {
    case "pin-unheld":
      return `${pinned}, but the lock's root importer holds no version of it`;
    case "pin-not-locked":
      return `${pinned}, not the locked ${problem.locked}`;
  }
};

const BUILD_FAILURE_FIELDS: FailureFieldsTable<BuildFailure, unknown> = {
  "file-step-failed": ({ failure }) => [
    `${FILE_STEP_LABELS[failure.step]} ${failure.path}:`,
    failure.detail,
  ],
  "stage-uncreatable": ({ failure }) => ["create the bundling stage:", failure.detail],
  "bundle-failed": ({ failure }) => ["bundle:", failure.detail],
  "package-root-unresolved": ({ failure }) => ["resolve the package root:", failure.path],
  "lock-unreadable": ({ failure }) => [
    `read ${failure.path}:`,
    mapLockFaultToText({ failure: failure.fault }),
  ],
  "manifest-invalid": ({ failure }) => [
    `${MANIFEST_LABELS[failure.manifest]}:`,
    failure.failure.detail,
  ],
  "piece-invalid": ({ failure }) => [`plan ${failure.path}:`, failure.detail.text],
  "pins-unlocked": ({ failure }) => [
    `the root dependency pins are not the versions ${failure.lock} locks:`,
    failure.problems.map(mapPinLockProblemToText).join("; "),
  ],
  "links-dead": ({ failure }) => [
    "a shipped page links to a file the package does not ship:",
    failure.links.map(({ page, target }) => `${page} links to ${target}`).join("; "),
  ],
  "versions-named": ({ failure }) => [
    "a shipped page names a Hone version, which goes stale on the next release:",
    failure.mentions.map(({ file, mention }) => `${file} names ${mention}`).join("; "),
  ],
  "imports-undeclared": ({ failure }) => [
    "bundle: an output imports what is neither a node: builtin, a declared peer nor a declared dependency:",
    failure.imports.map(({ output, specifier }) => `${output} imports ${specifier}`).join("; "),
  ],
  "package-code-bundled": ({ failure }) => [
    "bundle: an output carries an installed package's code, which the package imports by name instead:",
    failure.roots.map((root) => `${root} is bundled into the package`).join("; "),
  ],
  "entries-misplaced": ({ failure }) => [
    "bundle: an entry would not find the install root from its own module:",
    failure.entries
      .map(({ entryPoint, built }) => `${entryPoint} is not emitted with its own code at ${built}`)
      .join("; "),
  ],
  "catalogue-pages-unrendered": ({ failure }) => [
    "render the catalogue pages:",
    failure.detail.text,
  ],
  "declarations-unbuilt": ({ failure }) => [failure.detail.text],
};

const BUILD_FAILURE_PREFIX = "FAIL:";

export const mapBuildFailureToText = (request: { readonly failure: BuildFailure }): string =>
  [
    BUILD_FAILURE_PREFIX,
    ...mapFailureToFields({ table: BUILD_FAILURE_FIELDS, wording: request }),
  ].join(" ");
