import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";

import { failureDetailOf } from "../../../domain/failure-detail.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { isAbsolutePath } from "../../../domain/repository/absolute-path.ts";
import type { Result } from "../../../domain/result.ts";
import { createDefaultPathPort } from "../path-port.ts";
import { createDefaultDirectoryTreePort } from "./directory-tree-port.ts";

type TemporaryDirectoryFailure = { readonly detail: string };

const path = createDefaultPathPort({});
const tree = createDefaultDirectoryTreePort({});

export const createFreshDirectory = (request: {
  readonly parent: AbsolutePath;
  readonly prefix: string;
}): Result<AbsolutePath, TemporaryDirectoryFailure> => {
  try {
    const folder = mkdtempSync(path.join({ segments: [request.parent, request.prefix] }));
    if (isAbsolutePath(folder)) return { outcome: "ok", value: folder };
    rmSync(folder, { recursive: true, force: true });
    return { outcome: "failed", error: { detail: `${folder} is not a usable absolute path` } };
  } catch (thrown) {
    return { outcome: "failed", error: { detail: failureDetailOf({ thrown }) } };
  }
};

const readTemporaryRoot = (request: {
  readonly outside: AbsolutePath;
}): Result<AbsolutePath, TemporaryDirectoryFailure> => {
  try {
    const temporaryRoot = realpathSync(tmpdir());
    const location = path.relative({ from: realpathSync(request.outside), to: temporaryRoot });
    if (
      location.relation === "within-root" &&
      location.path !== ".." &&
      !location.path.startsWith("../")
    ) {
      return {
        outcome: "failed",
        error: { detail: "The system temporary directory must be outside the checked repository" },
      };
    }
    if (isAbsolutePath(temporaryRoot)) return { outcome: "ok", value: temporaryRoot };
    return {
      outcome: "failed",
      error: { detail: `${temporaryRoot} is not a usable absolute path` },
    };
  } catch (thrown) {
    return { outcome: "failed", error: { detail: failureDetailOf({ thrown }) } };
  }
};

export const createTemporaryDirectoryOutside = (request: {
  readonly outside: AbsolutePath;
}): Result<AbsolutePath, TemporaryDirectoryFailure> => {
  const temporaryRoot = readTemporaryRoot(request);
  if (temporaryRoot.outcome === "failed") return temporaryRoot;
  return createFreshDirectory({ parent: temporaryRoot.value, prefix: "hone-" });
};

type TemporaryDirectoryUseFailure = {
  readonly kind: "temporary-directory-failed";
  readonly detail: string;
};

const createUseFailure = (
  detail: string,
): { readonly outcome: "failed"; readonly error: TemporaryDirectoryUseFailure } => ({
  outcome: "failed",
  error: { kind: "temporary-directory-failed", detail },
});

const runInDirectory = <Value, Failure>(request: {
  readonly folder: AbsolutePath;
  readonly use: (folder: AbsolutePath) => Result<Value, Failure>;
}): Result<Value, Failure | TemporaryDirectoryUseFailure> => {
  try {
    return request.use(request.folder);
  } catch (thrown) {
    return createUseFailure(failureDetailOf({ thrown }));
  }
};

export const withTemporaryDirectory = <Value, Failure>(request: {
  readonly outside: AbsolutePath;
  readonly use: (folder: AbsolutePath) => Result<Value, Failure>;
}): Result<Value, Failure | TemporaryDirectoryUseFailure> => {
  const created = createTemporaryDirectoryOutside(request);
  if (created.outcome === "failed") return createUseFailure(created.error.detail);
  const used = runInDirectory({ folder: created.value, use: request.use });
  const removed = tree.remove({ path: created.value });
  if (used.outcome === "failed") return used;
  return removed.outcome === "failed" ? createUseFailure(removed.error.detail) : used;
};
