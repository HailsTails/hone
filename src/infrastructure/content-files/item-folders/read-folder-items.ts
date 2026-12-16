import type { DirectoryPort } from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { VersionTwoLoadFailure } from "../../../domain/report/load-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { PlacedItem } from "./item-document.ts";
import {
  type ItemFiles,
  type ItemHolder,
  mapPathToHolder,
  mapPathsToItemFiles,
} from "./item-identity.ts";
import { listItemFiles } from "./item-listing.ts";
import { createPlacedItem, type FactsText } from "./placed-item.ts";

type ItemFolderFiles = {
  readonly fileText: FileTextPort;
  readonly directory: DirectoryPort;
  readonly path: Pick<PathPort, "join">;
  readonly root: AbsolutePath;
};

type ItemRead = Result<PlacedItem, VersionTwoLoadFailure>;

const malformed = (request: {
  readonly path: string;
  readonly detail: string;
}): VersionTwoLoadFailure => ({
  kind: "file-malformed",
  path: request.path,
  detail: request.detail,
});

const readText = (request: {
  readonly fileText: FileTextPort;
  readonly path: string;
}): Result<string, VersionTwoLoadFailure> => {
  const text = request.fileText.read({ path: request.path });
  return text.outcome === "failed"
    ? {
        outcome: "failed",
        error: { kind: "file-unreadable", path: request.path, detail: text.error.detail },
      }
    : text;
};

const readFacts = (request: {
  readonly fileText: FileTextPort;
  readonly path: string;
  readonly files: ItemFiles;
}): Result<FactsText, VersionTwoLoadFailure> => {
  if (request.files.factsFile === "absent") {
    return { outcome: "ok", value: { file: "absent" } };
  }
  const text = readText(request);
  return text.outcome === "failed"
    ? text
    : { outcome: "ok", value: { file: "present", text: text.value } };
};

const readPlacedItem = (request: ItemFolderFiles & { readonly files: ItemFiles }): ItemRead => {
  const join = (file: string): string => request.path.join({ segments: [request.root, file] });
  const page = readText({ fileText: request.fileText, path: join(request.files.page) });
  if (page.outcome === "failed") {
    return page;
  }
  const facts = readFacts({
    fileText: request.fileText,
    path: join(request.files.facts),
    files: request.files,
  });
  if (facts.outcome === "failed") {
    return facts;
  }
  const prosedItem = createPlacedItem({
    files: request.files,
    page: page.value,
    facts: facts.value,
  });
  if (prosedItem.outcome === "failed") {
    const { error } = prosedItem;
    return {
      outcome: "failed",
      error:
        error.kind === "facts-in-page"
          ? { kind: "item-facts-in-page", path: join(error.path) }
          : malformed({ path: join(error.path), detail: error.refusal }),
    };
  }
  return {
    outcome: "ok",
    value: { ...prosedItem.value.placed, sourceFile: join(request.files.page) },
  };
};

const readPlacedItems = (
  request: ItemFolderFiles & { readonly files: readonly string[] },
): Result<readonly PlacedItem[], VersionTwoLoadFailure> => {
  const paired = mapPathsToItemFiles({ paths: request.files });
  if (paired.outcome === "failed") {
    return {
      outcome: "failed",
      error: malformed({
        path: request.path.join({ segments: [request.root, paired.error.path] }),
        detail: paired.error.refusal,
      }),
    };
  }
  const reads = paired.value.map((files) => readPlacedItem({ ...request, files }));
  const failure = reads.find((each) => each.outcome === "failed");
  return failure?.outcome === "failed"
    ? failure
    : {
        outcome: "ok",
        value: reads.flatMap((each) => (each.outcome === "ok" ? [each.value] : [])),
      };
};

export const readFolderItems = (
  request: ItemFolderFiles & { readonly within: readonly string[]; readonly holder: ItemHolder },
): Result<readonly PlacedItem[], VersionTwoLoadFailure> => {
  const files = listItemFiles(request);
  return files.outcome === "failed"
    ? {
        outcome: "failed",
        error: { kind: "file-unreadable", path: files.error.path, detail: files.error.detail },
      }
    : readPlacedItems({
        ...request,
        files: files.value.filter((path) => mapPathToHolder({ path }) === request.holder),
      });
};
