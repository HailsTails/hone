import type { FileTextPort } from "../../src/application/ports/file-system/file-text-port.ts";
import { gatheredOutcomes } from "../../src/domain/gathered-outcomes.ts";
import type { Result } from "../../src/domain/result.ts";
import { listRepositoryFiles, type SourceTree } from "../architecture/source-files.ts";
import type { ShippedText } from "../packaging/building/package-guards.ts";

export type RepositoryPages = {
  readonly pages: readonly ShippedText[];
  readonly paths: readonly string[];
};

type PageReading = SourceTree & { readonly fileText: Pick<FileTextPort, "read"> };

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
  const paths = listRepositoryFiles(request);
  if (paths.outcome === "failed") {
    return paths;
  }
  const pages = gatheredOutcomes({
    outcomes: paths.value
      .filter((file) => PAGE.test(file))
      .map((file) => readPage({ ...request, file })),
  });
  return pages.outcome === "failed"
    ? pages
    : { outcome: "ok", value: { pages: pages.value, paths: paths.value } };
};
