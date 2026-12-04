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

type TemporaryFolderFailure = {
  readonly kind: "temporary-directory-failed";
  readonly detail: string;
};

const createFolderFailure = (
  detail: string,
): { readonly outcome: "failed"; readonly error: TemporaryFolderFailure } => ({
  outcome: "failed",
  error: { kind: "temporary-directory-failed", detail },
});

export const withTemporaryDirectory = <Value, Failure>(request: {
  readonly outside: AbsolutePath;
  readonly use: (folder: AbsolutePath) => Result<Value, Failure>;
}): Result<Value, Failure | TemporaryFolderFailure> => {
  const created = createTemporaryDirectoryOutside(request);
  if (created.outcome === "failed") return createFolderFailure(created.error.detail);
  const folder = created.value;
  try {
    const used = request.use(folder);
    const removed = tree.remove({ path: folder });
    if (used.outcome === "failed") return used;
    return removed.outcome === "failed" ? createFolderFailure(removed.error.detail) : used;
  } finally {
    tree.remove({ path: folder });
  }
};
