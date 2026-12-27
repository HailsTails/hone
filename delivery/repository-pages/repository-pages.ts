import type {
  FileReadResult,
  FileTextPort,
} from "../../src/application/ports/file-system/file-text-port.ts";
import type { GitPort } from "../../src/application/ports/git-port.ts";
import type { PathPort } from "../../src/application/ports/host/path-port.ts";
import { gatheredOutcomes } from "../../src/domain/gathered-outcomes.ts";
import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { GitFailure } from "../../src/domain/repository/git-failure.ts";
import {
  mapListedEntriesToPaths,
  mapListedEntriesToUnheldNames,
} from "../../src/domain/repository/listed-entry.ts";
import type { Result } from "../../src/domain/result.ts";
import type { ShippedText } from "../packaging/building/package-guards.ts";

export type RepositoryPages = {
  readonly pages: readonly ShippedText[];
  readonly paths: readonly string[];
};

export type RepositoryPagesFailure =
  | { readonly kind: "tracked-paths-unlisted"; readonly failure: GitFailure }
  | { readonly kind: "tracked-name-unheld"; readonly name: string }
  | {
      readonly kind: "page-unread";
      readonly page: string;
      readonly failure: Extract<FileReadResult, { readonly outcome: "failed" }>["error"];
    };

type PageReading = {
  readonly repoRoot: AbsolutePath;
  readonly git: Pick<GitPort, "trackedEntries">;
  readonly fileText: Pick<FileTextPort, "read">;
  readonly path: Pick<PathPort, "join">;
};

const PAGE = /\.md$/;

const readPage = (
  request: PageReading & { readonly file: string },
): Result<readonly ShippedText[], RepositoryPagesFailure> => {
  const { file } = request;
  const text = request.fileText.read({
    path: request.path.join({ segments: [request.repoRoot, file] }),
  });
  return text.outcome === "failed"
    ? { outcome: "failed", error: { kind: "page-unread", page: file, failure: text.error } }
    : { outcome: "ok", value: [{ path: file, text: text.value }] };
};

export const readRepositoryPages = (
  request: PageReading,
): Result<RepositoryPages, RepositoryPagesFailure> => {
  const tracked = request.git.trackedEntries({ repoRoot: request.repoRoot });
  if (tracked.outcome === "failed") {
    return { outcome: "failed", error: { kind: "tracked-paths-unlisted", failure: tracked.error } };
  }
  const [unheld] = mapListedEntriesToUnheldNames({ entries: tracked.value });
  if (unheld !== undefined) {
    return { outcome: "failed", error: { kind: "tracked-name-unheld", name: unheld } };
  }
  const paths = mapListedEntriesToPaths({ entries: tracked.value });
  const pages = gatheredOutcomes({
    outcomes: paths.filter((file) => PAGE.test(file)).map((file) => readPage({ ...request, file })),
  });
  return pages.outcome === "failed"
    ? pages
    : { outcome: "ok", value: { pages: pages.value, paths } };
};
