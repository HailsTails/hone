import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";

import { failureDetailOf } from "../../../domain/failure-detail.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import { isAbsolutePath } from "../../../domain/repository/absolute-path.ts";
import type { Result } from "../../../domain/result.ts";
import { createDefaultPathPort } from "../path-port.ts";

const path = createDefaultPathPort({});

export const createFreshDirectory = (request: {
  readonly parent: string;
  readonly prefix: string;
}): Result<AbsolutePath, { readonly detail: string }> => {
  try {
    const folder = mkdtempSync(path.join({ segments: [request.parent, request.prefix] }));
    if (isAbsolutePath(folder)) return { outcome: "ok", value: folder };
    rmSync(folder, { recursive: true, force: true });
    return { outcome: "failed", error: { detail: `${folder} is not a usable absolute path` } };
  } catch (thrown) {
    return { outcome: "failed", error: { detail: failureDetailOf({ thrown }) } };
  }
};

const readTemporaryRoot = (request: { readonly outside: AbsolutePath }): string => {
  const temporaryRoot = realpathSync(tmpdir());
  const location = path.relative({ from: realpathSync(request.outside), to: temporaryRoot });
  if (
    location.relation === "within-root" &&
    location.path !== ".." &&
    !location.path.startsWith("../")
  ) {
    throw new Error("The system temporary directory must be outside the checked repository");
  }
  return temporaryRoot;
};

export const createTemporaryDirectoryOutside = (request: {
  readonly outside: AbsolutePath;
}): Result<AbsolutePath, { readonly detail: string }> => {
  try {
    return createFreshDirectory({ parent: readTemporaryRoot(request), prefix: "hone-" });
  } catch (thrown) {
    return { outcome: "failed", error: { detail: failureDetailOf({ thrown }) } };
  }
};

export const withTemporaryDirectory = <Value>(request: {
  readonly outside: AbsolutePath;
  readonly use: (folder: string) => Value;
}): Value => {
  const created = createTemporaryDirectoryOutside(request);
  if (created.outcome === "failed") throw new Error(created.error.detail);
  try {
    return request.use(created.value);
  } finally {
    rmSync(created.value, { recursive: true, force: true });
  }
};
