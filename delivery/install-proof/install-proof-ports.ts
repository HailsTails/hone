import { createHash } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

import type { DirectoryTreePort } from "../../src/application/ports/file-system/directory-tree-port.ts";
import type { Result } from "../../src/domain/result.ts";
import { absolutePathSchema } from "../../src/infrastructure/content-files/absolute-path.ts";
import { createDefaultDirectoryTreePort } from "../../src/infrastructure/node/file-system/directory-tree-port.ts";
import type { EntryDisposition, EntryKind, StepRun } from "./install-proof-plan.ts";

export type EffectFailure = { readonly kind: "effect-failed"; readonly detail: string };

export type CopiedEntry = { readonly name: string; readonly entryKind: EntryKind };

export type ListedEntry = {
  readonly path: string;
  readonly name: string;
  readonly entryKind: EntryKind;
};

export type ScratchFilesPort = {
  readonly createTemporaryDirectory: (request: {
    readonly prefix: string;
  }) => Result<string, EffectFailure>;
  readonly removeTree: (request: { readonly path: string }) => Result<null, EffectFailure>;
  readonly makeDirectory: (request: { readonly path: string }) => Result<null, EffectFailure>;
  readonly copyTree: (request: {
    readonly from: string;
    readonly to: string;
    readonly disposition: (entry: CopiedEntry) => EntryDisposition;
  }) => Result<null, EffectFailure>;
  readonly listTree: (request: {
    readonly path: string;
  }) => Result<readonly ListedEntry[], EffectFailure>;
  readonly digestOf: (request: { readonly path: string }) => Result<string, EffectFailure>;
  readonly realPathOf: (request: { readonly path: string }) => Result<string, EffectFailure>;
};

export type ScratchFilesSurface = {
  readonly makeTemporaryDirectory: (request: { readonly prefix: string }) => string;
  readonly makeDirectory: (request: { readonly path: string }) => void;
  readonly copyTree: (request: {
    readonly from: string;
    readonly to: string;
    readonly disposition: (entry: CopiedEntry) => EntryDisposition;
  }) => void;
  readonly digestOf: (request: { readonly path: string }) => string;
  readonly realPathOf: (request: { readonly path: string }) => string;
};

export type ProofCommand = "git" | "npm" | "pnpm" | "node";

export type CommandRunPort = {
  readonly run: (request: {
    readonly command: ProofCommand;
    readonly arguments: readonly string[];
    readonly directory: string;
  }) => StepRun;
};

const failureDetail = (request: { readonly thrown: unknown }): string =>
  request.thrown instanceof Error ? request.thrown.message : String(request.thrown);

const attempted = <T>(request: { readonly action: () => T }): Result<T, EffectFailure> => {
  try {
    return { outcome: "ok", value: request.action() };
  } catch (thrown) {
    return {
      outcome: "failed",
      error: { kind: "effect-failed", detail: failureDetail({ thrown }) },
    };
  }
};

const completed = (request: { readonly action: () => void }): Result<null, EffectFailure> =>
  attempted({
    action: () => {
      request.action();
      return null;
    },
  });

const treeFailureOf = (request: {
  readonly detail: string;
}): { readonly outcome: "failed"; readonly error: EffectFailure } => ({
  outcome: "failed",
  error: { kind: "effect-failed", detail: request.detail },
});

export const createScratchFilesPort = (options: {
  readonly surface: ScratchFilesSurface;
  readonly tree: DirectoryTreePort;
}): ScratchFilesPort => ({
  createTemporaryDirectory: (request) =>
    attempted({ action: () => options.surface.makeTemporaryDirectory({ prefix: request.prefix }) }),
  removeTree: (request) => {
    const path = absolutePathSchema.safeParse(request.path);
    if (!path.success) {
      return treeFailureOf({ detail: `${request.path} is not an absolute path` });
    }
    const removed = options.tree.remove({ path: path.data });
    return removed.outcome === "ok"
      ? { outcome: "ok", value: null }
      : treeFailureOf({ detail: removed.error.detail });
  },
  makeDirectory: (request) =>
    completed({ action: () => options.surface.makeDirectory({ path: request.path }) }),
  copyTree: (request) =>
    completed({
      action: () =>
        options.surface.copyTree({
          from: request.from,
          to: request.to,
          disposition: request.disposition,
        }),
    }),
  listTree: (request) => {
    const path = absolutePathSchema.safeParse(request.path);
    if (!path.success) {
      return treeFailureOf({ detail: `${request.path} is not an absolute path` });
    }
    const listed = options.tree.list({ path: path.data });
    return listed.outcome === "ok"
      ? {
          outcome: "ok",
          value: listed.value.map(({ path, name, kind }) => ({
            path,
            name,
            entryKind: kind === "directory" ? "folder" : "file",
          })),
        }
      : treeFailureOf({ detail: listed.error.detail });
  },
  digestOf: (request) =>
    attempted({ action: () => options.surface.digestOf({ path: request.path }) }),
  realPathOf: (request) =>
    attempted({ action: () => options.surface.realPathOf({ path: request.path }) }),
});

export const defaultScratchFilesSurface: ScratchFilesSurface = {
  makeTemporaryDirectory: (request) => realpathSync(mkdtempSync(join(tmpdir(), request.prefix))),
  makeDirectory: (request) => {
    mkdirSync(request.path, { recursive: true });
  },
  copyTree: (request) => {
    cpSync(request.from, request.to, {
      recursive: true,
      filter: (source) =>
        request.disposition({
          name: basename(source),
          entryKind: statSync(source).isDirectory() ? "folder" : "file",
        }) === "kept",
    });
  },
  digestOf: (request) => createHash("sha256").update(readFileSync(request.path)).digest("hex"),
  realPathOf: (request) => realpathSync.native(request.path),
};

export const createDefaultScratchFilesPort = (_options: Record<string, never>): ScratchFilesPort =>
  createScratchFilesPort({
    surface: defaultScratchFilesSurface,
    tree: createDefaultDirectoryTreePort({}),
  });
