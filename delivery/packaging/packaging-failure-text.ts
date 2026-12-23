import {
  type FailureFieldsTable,
  mapFailureToFields,
} from "../../src/infrastructure/printed-report/load-failures/failure-fields-table.ts";
import { mapLoadFailureToText } from "../../src/infrastructure/printed-report/load-failures/load-failure-text.ts";
import { mapEffectFailureToText } from "../install-proof/effect-failure-text.ts";
import type { BuildFailure, BuildFileStep, PinLockProblem } from "./building/build-failure.ts";
import type { CataloguePageFailure } from "./catalogue-pages/catalogue-page-failure.ts";
import type { PackageCommandFailure } from "./packing/packing-failure.ts";
import {
  type LockFault,
  type LockVersionProblem,
  SUPPORTED_LOCKFILE_VERSION,
} from "./published-manifest/pnpm-lock.ts";
import type {
  DeclarationDiagnostic,
  DeclarationFailure,
  DeclarationRefusal,
  DeclarationsUnbuilt,
  ModuleNamed,
  PublicationProblem,
} from "./type-declarations/declaration-failure.ts";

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

const CATALOGUE_PAGE_FAILURE_FIELDS: FailureFieldsTable<CataloguePageFailure, unknown> = {
  "entry-missing": ({ failure }) => [`the ${failure.listing} hold no ${failure.name}`],
  "case-owes-nothing": ({ failure }) => [`the case ${failure.case} owes nothing`],
  "source-missing": ({ failure }) => [`${failure.path} is not among the files`],
  "item-file-refused": ({ failure }) => [
    mapLoadFailureToText({
      failure: { kind: "file-malformed", path: failure.path, detail: failure.detail },
    }),
  ],
  "facts-in-page": ({ failure }) => [
    `${failure.path} holds its facts in a fenced json block; move them into the .json file beside it`,
  ],
  "catalogue-unloaded": ({ failure }) => [mapLoadFailureToText({ failure: failure.failure })],
};

const ONLY_TYPES =
  "a shipped declaration may hold only type declarations, type-only imports and type-only exports";

const mapModuleToText = (request: { readonly from: ModuleNamed }): string =>
  request.from.kind === "specifier" ? request.from.specifier : "another module";

const DECLARATION_REFUSAL_FIELDS: FailureFieldsTable<DeclarationRefusal, unknown> = {
  "value-exported": ({ failure }) => [
    `"${failure.name}" is exported but is not a type declared or imported as a type here`,
  ],
  "value-re-exported": ({ failure }) => [`a value re-export from ${mapModuleToText(failure)}`],
  "value-imported": ({ failure }) => [`a value import from ${mapModuleToText(failure)}`],
  "module-declared": ({ failure }) => [`the module declaration "${failure.name}"`],
  "import-equals": ({ failure }) => [`the import-equals "${failure.name}"`],
  "namespace-exported": ({ failure }) => [`"export as namespace ${failure.name}"`],
  "statement-unpublishable": ({ failure }) => [`a statement of kind ${failure.syntaxKind}`],
  "dropped-value-queried": ({ failure }) => [
    `a type query names local value "${failure.name}" dropped from this file`,
  ],
};

const mapDiagnosticToText = (request: { readonly diagnostic: DeclarationDiagnostic }): string =>
  request.diagnostic.place.kind === "file"
    ? `${request.diagnostic.place.path}: ${request.diagnostic.message.text}`
    : request.diagnostic.message.text;

const PUBLICATION_PROBLEM_FIELDS: FailureFieldsTable<PublicationProblem, unknown> = {
  "emit-diagnosed": ({ failure }) => [`declaration emit reported: ${mapDiagnosticToText(failure)}`],
  "statement-refused": ({ failure }) => [
    `declaration emit reported: ${failure.path}: ${mapFailureToFields({ table: DECLARATION_REFUSAL_FIELDS, wording: { failure: failure.refusal } }).join("")}; ${ONLY_TYPES}`,
  ],
  "reached-unemitted": ({ failure }) => [`${failure.path} is reached but was not emitted`],
  "import-unshipped": ({ failure }) => [
    `${failure.path} imports ${failure.specifier}, which is neither shipped nor a required peer`,
  ],
};

const DECLARATION_FAILURE_FIELDS: FailureFieldsTable<DeclarationFailure, unknown> = {
  "typescript-unloaded": ({ failure }) => [
    failure.failures.map(({ kind }) => `load typescript: ${kind}`).join("\n"),
  ],
  "project-config-unread": ({ failure }) => [`read ${failure.path}: ${failure.message.text}`],
};

const DECLARATIONS_UNBUILT_FIELDS: FailureFieldsTable<DeclarationsUnbuilt, unknown> = {
  "emit-failed": ({ failure }) => [
    `emit declarations: ${mapFailureToFields({ table: DECLARATION_FAILURE_FIELDS, wording: { failure: failure.failure } }).join("")}`,
  ],
  "publication-refused": ({ failure }) => [
    `publish declarations: ${failure.problems
      .map((problem) =>
        mapFailureToFields({
          table: PUBLICATION_PROBLEM_FIELDS,
          wording: { failure: problem },
        }).join(""),
      )
      .join("; ")}`,
  ],
};

const BUILD_FAILURE_FIELDS: FailureFieldsTable<BuildFailure, unknown> = {
  "file-step-failed": ({ failure }) => [
    `${FILE_STEP_LABELS[failure.step]} ${failure.path}:`,
    mapEffectFailureToText({ failure: failure.detail }),
  ],
  "stage-uncreatable": ({ failure }) => [
    "create the bundling stage:",
    mapEffectFailureToText({ failure: failure.detail }),
  ],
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
    mapFailureToFields({
      table: CATALOGUE_PAGE_FAILURE_FIELDS,
      wording: { failure: failure.failure },
    }).join(" "),
  ],
  "declarations-unbuilt": ({ failure }) => [
    mapFailureToFields({
      table: DECLARATIONS_UNBUILT_FIELDS,
      wording: { failure: failure.failure },
    }).join(""),
  ],
};

const BUILD_FAILURE_PREFIX = "FAIL:";

const mapBuildFailureToFields = (request: { readonly failure: BuildFailure }): readonly string[] =>
  mapFailureToFields({ table: BUILD_FAILURE_FIELDS, wording: request });

const PACKAGE_COMMAND_FAILURE_FIELDS: FailureFieldsTable<PackageCommandFailure, unknown> = {
  "build-failed": ({ failure }) => mapBuildFailureToFields({ failure: failure.failure }),
  "pack-destination-uncreatable": ({ failure }) => [
    `create ${failure.path}:`,
    mapEffectFailureToText({ failure: failure.detail }),
  ],
  "npm-pack-failed": ({ failure }) => [
    `npm pack ${failure.outputRoot}:`,
    JSON.stringify(failure.run),
  ],
  "tarballs-not-one": ({ failure }) => [
    `npm pack left ${failure.count} tarballs in ${failure.destination}, not one`,
  ],
  "builds-differ": ({ failure }) => [
    `package determinism: two builds differ in`,
    failure.files.join(", "),
  ],
  "tarballs-differ": () => [`package determinism: the two builds' packed tarballs differ`],
  "built-file-unread": ({ failure }) => [
    `package determinism: read ${failure.failure.path}:`,
    failure.failure.detail.text,
  ],
  "tarball-digest-unread": ({ failure }) => [
    `package determinism: digest ${failure.path}:`,
    mapEffectFailureToText({ failure: failure.detail }),
  ],
  "package-root-unlocated": ({ failure }) => [`locate the package root:`, failure.detail],
  "artefacts-uncleared": ({ failure }) => [
    `clear ${failure.path}:`,
    mapEffectFailureToText({ failure: failure.detail }),
  ],
  "temporary-root-uncreatable": ({ failure }) => [
    `create a temporary root:`,
    mapEffectFailureToText({ failure: failure.detail }),
  ],
  "temporary-root-unremovable": ({ failure }) => [
    `remove ${failure.path}:`,
    mapEffectFailureToText({ failure: failure.detail }),
  ],
};

export const mapPackageCommandFailureToText = (request: {
  readonly failure: PackageCommandFailure;
}): string =>
  [
    BUILD_FAILURE_PREFIX,
    ...mapFailureToFields({ table: PACKAGE_COMMAND_FAILURE_FIELDS, wording: request }),
  ].join(" ");
