import type { DirectoryPort } from "../../../application/ports/file-system/directory-port.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import { SYMPTOM_CATALOGUE_SEGMENTS } from "../../../domain/language-layer/symptom-catalogue-location.ts";
import type { VersionTwoLoadFailure } from "../../../domain/report/load-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import { absolutePathSchema } from "../../content-files/absolute-path.ts";
import {
  type ItemFiles,
  mapPathsToItemFiles,
  PAGE_EXTENSION,
} from "../../content-files/item-folders/item-identity.ts";
import { listRootItemFiles } from "../../content-files/item-folders/item-listing.ts";
import {
  mapFactsPageToItemFileTexts,
  mapTextToItemPage,
} from "../../content-files/item-folders/item-text.ts";

export type MovedFile = { readonly path: AbsolutePath; readonly text: string };

type ItemFactsSource = {
  readonly fileText: FileTextPort;
  readonly directory: DirectoryPort;
  readonly path: Pick<PathPort, "join">;
  readonly ruleSetRoot: AbsolutePath;
};

type Moves = Result<readonly MovedFile[], VersionTwoLoadFailure>;

const mapMovesToMoveList = (moves: readonly Moves[]): Moves => {
  const failure = moves.find((each) => each.outcome === "failed");
  return (
    failure ?? {
      outcome: "ok",
      value: moves.flatMap((each) => (each.outcome === "ok" ? each.value : [])),
    }
  );
};

const readItemMoves = (
  request: ItemFactsSource & { readonly itemRoot: AbsolutePath; readonly files: ItemFiles },
): Moves => {
  const page = request.path.join({ segments: [request.itemRoot, request.files.page] });
  const text = request.fileText.read({ path: page });
  if (text.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "file-unreadable", path: page, detail: text.error.detail },
    };
  }
  const read = mapTextToItemPage({ text: text.value });
  if (read.outcome === "ok" || read.error.kind === "malformed") {
    return { outcome: "ok", value: [] };
  }
  const moved = mapFactsPageToItemFileTexts({ text: text.value });
  return moved.outcome === "failed"
    ? { outcome: "failed", error: { kind: "file-malformed", path: page, detail: moved.error } }
    : mapMovesToMoveList(
        moved.value.map(({ extension, text: movedText }): Moves => {
          const target = `${page.slice(0, -PAGE_EXTENSION.length)}${extension}`;
          const placed = absolutePathSchema.safeParse(target);
          return placed.success
            ? { outcome: "ok", value: [{ path: placed.data, text: movedText }] }
            : {
                outcome: "failed",
                error: { kind: "file-unwritable", path: target, detail: "is not an absolute path" },
              };
        }),
      );
};

export const readItemFactsMoves = (request: ItemFactsSource): Moves => {
  const joined = request.path.join({
    segments: [request.ruleSetRoot, ...SYMPTOM_CATALOGUE_SEGMENTS],
  });
  const itemRoot = absolutePathSchema.safeParse(joined);
  if (!itemRoot.success) {
    return {
      outcome: "failed",
      error: { kind: "file-unreadable", path: joined, detail: "is not an absolute path" },
    };
  }
  if (request.fileText.exists({ path: itemRoot.data }) === "absent") {
    return { outcome: "ok", value: [] };
  }
  const listed = listRootItemFiles({ ...request, root: itemRoot.data });
  if (listed.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "file-unreadable", path: listed.error.path, detail: listed.error.detail },
    };
  }
  const paired = mapPathsToItemFiles({ paths: listed.value });
  if (paired.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: request.path.join({ segments: [itemRoot.data, paired.error.path] }),
        detail: paired.error.refusal,
      },
    };
  }
  return mapMovesToMoveList(
    paired.value
      .filter((files) => files.factsFile === "absent")
      .map((files) => readItemMoves({ ...request, itemRoot: itemRoot.data, files })),
  );
};
