import {
  type FailureFieldsTable,
  mapFailureToFields,
} from "../../src/infrastructure/printed-report/load-failures/failure-fields-table.ts";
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
