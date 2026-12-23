import type { FileTextPort } from "../../src/application/ports/file-system/file-text-port.ts";
import type { GitPort } from "../../src/application/ports/git-port.ts";
import type { PathPort } from "../../src/application/ports/host/path-port.ts";
import { gatheredOutcomes } from "../../src/domain/gathered-outcomes.ts";
import type { AbsolutePath } from "../../src/domain/repository/absolute-path-types.ts";
import type { Result } from "../../src/domain/result.ts";
import { mapGitFaultToText } from "../../src/infrastructure/printed-report/git-fault-text.ts";
import type { ShippedText } from "../packaging/building/package-guards.ts";

export type RepositoryPages = {
  readonly pages: readonly ShippedText[];
  readonly paths: readonly string[];
};

type PageReading = {
  readonly repoRoot: AbsolutePath;
  readonly git: Pick<GitPort, "trackedPaths">;
  readonly fileText: Pick<FileTextPort, "read">;
  readonly path: Pick<PathPort, "join">;
};

const PAGE = /\.md$/;

const readPage = (
  request: PageReading & { readonly file: string },
): Result<readonly ShippedText[], string> => {
  const { file } = request;
  const text = request.fileText.read({
    path: request.path.join({ segments: [request.repoRoot, file] }),
  });
  return text.outcome === "failed"
    ? { outcome: "failed", error: `${file}: ${text.error.detail}` }
    : { outcome: "ok", value: [{ path: file, text: text.value }] };
};

export const readRepositoryPages = (request: PageReading): Result<RepositoryPages, string> => {
  const tracked = request.git.trackedPaths({ repoRoot: request.repoRoot });
  if (tracked.outcome === "failed") {
    return {
      outcome: "failed",
      error: `${tracked.error.command}: ${mapGitFaultToText(tracked.error)}`,
    };
  }
  const pages = gatheredOutcomes({
    outcomes: tracked.value
      .filter((file) => PAGE.test(file))
      .map((file) => readPage({ ...request, file })),
  });
  return pages.outcome === "failed"
    ? pages
    : { outcome: "ok", value: { pages: pages.value, paths: tracked.value } };
};
