import { mapEditionToReach } from "../../../../../domain/rule-set/edition-reach.ts";
import type { WrittenEdition } from "../../../../../domain/rule-set/edition-types.ts";
import type { CheckBinding } from "../../../../../domain/runner/check-binding.ts";
import { mapFileToFolderScope } from "../../runner/pieces/source-scope.ts";
import type { PieceHit, WalkerPiece } from "../../runner/pieces/walker-piece.ts";

const sourceEligibility = (request: { readonly file: string }): "eligible" | "excluded" => {
  if (!request.file.endsWith(".ts") && !request.file.endsWith(".tsx")) return "excluded";
  if (mapFileToFolderScope({ file: request.file }) === "generated") return "excluded";
  return "eligible";
};

const FORBIDDEN_FILENAMES: readonly string[] = [
  "types.ts",
  "interfaces.ts",
  "models.ts",
  "enums.ts",
  "utils.ts",
  "util.ts",
  "helpers.ts",
  "helper.ts",
  "common.ts",
  "lib.ts",
  "misc.ts",
  "shared.ts",
];

const TEST_DRAWERS_EDITION: WrittenEdition = "2";

const FIRST_EDITION_FOLDERS: readonly string[] = [
  "utils",
  "helpers",
  "common",
  "lib",
  "misc",
  "shared",
  "scripts",
  "values",
  "tests",
  "test",
  "__tests__",
];

const TEST_DRAWER_FOLDERS: readonly string[] = [...FIRST_EDITION_FOLDERS, "testing", "fixtures"];

const mapBindingToFolders = (request: { readonly binding: CheckBinding }): readonly string[] =>
  mapEditionToReach({ edition: request.binding.edition, introducedIn: TEST_DRAWERS_EDITION }) ===
  "reached"
    ? TEST_DRAWER_FOLDERS
    : FIRST_EDITION_FOLDERS;

const mapBindingToHits = (request: {
  readonly binding: CheckBinding;
  readonly segments: readonly string[];
}): readonly PieceHit[] => {
  const fileName = request.segments.at(-1) ?? "";
  const folders = mapBindingToFolders({ binding: request.binding });
  const folder = request.segments.find((segment) => folders.includes(segment));
  const snippets = [
    ...(FORBIDDEN_FILENAMES.includes(fileName)
      ? [`forbidden categorical filename: ${fileName}`]
      : []),
    ...(folder === undefined ? [] : [`forbidden categorical folder: ${folder}`]),
  ];
  return snippets.map((snippet) => ({
    check: request.binding.address,
    anchor: { line: 1, column: 0 },
    snippet,
  }));
};

export const check: WalkerPiece = {
  createPreparedCheck: ({ bindings }) => ({
    outcome: "ok",
    value: {
      createFileCheck: ({ file }) => {
        if (sourceEligibility({ file }) === "excluded") {
          return { outcome: "ok", value: { kind: "skipped" } };
        }
        const segments = file.split("/");
        const hits = bindings.flatMap((binding) => mapBindingToHits({ binding, segments }));
        return { outcome: "ok", value: { kind: "complete", hits } };
      },
      readHits: () => ({ outcome: "ok", value: [] }),
    },
  }),
};
