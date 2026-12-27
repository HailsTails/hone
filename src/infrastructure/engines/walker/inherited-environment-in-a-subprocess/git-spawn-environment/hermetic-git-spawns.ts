import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { TestFiles } from "../../../../../domain/settings/test-files.ts";
import type { CodeLine } from "../../runner/pieces/code-text.ts";
import { mapFileToRole, mapFileToFolderScope } from "../../runner/pieces/source-scope.ts";
import type { WalkerPiece } from "../../runner/pieces/walker-piece.ts";

const TEST_EXTENSION = /\.(?:tsx?|mjs|js)$/;

const mapFileToTestEligibility = (request: {
  readonly file: RepoPath;
  readonly testFiles: TestFiles;
}): "eligible" | "skipped" =>
  mapFileToFolderScope(request) === "authored" &&
  TEST_EXTENSION.test(request.file) &&
  mapFileToRole(request) === "test"
    ? "eligible"
    : "skipped";

const GIT_SPAWN_PATTERN =
  /\b(?:spawnSync|spawn|execFileSync|execFile|execSync|exec|execa|execaSync)\s*\(\s*(?:"git"|'git'|`git`)/g;
const HERMETIC_ENVIRONMENT_PATTERN =
  /\benv\s*:\s*[^,\n]*\b(?:hermeticGitEnvironment|withoutInheritedGitBindings|environment)\b/;
const AMBIENT_ENVIRONMENT_PATTERN = /\benv\s*:\s*[^,\n]*\bprocess\.env\b/;

const mapLineToSpawnPlacement = (request: {
  readonly line: CodeLine;
}): "in-code" | "outside-code" =>
  [...request.line.source.matchAll(GIT_SPAWN_PATTERN)].some(
    (spawn) => request.line.code[spawn.index] === request.line.source[spawn.index],
  )
    ? "in-code"
    : "outside-code";

export const check: WalkerPiece = {
  createPreparedCheck: ({ bindings, repository }) => ({
    outcome: "ok",
    value: {
      createFileCheck: ({ file }) => {
        if (mapFileToTestEligibility({ file, testFiles: repository.testFiles }) === "skipped") {
          return { outcome: "ok", value: { kind: "skipped" } };
        }
        return {
          outcome: "ok",
          value: {
            kind: "code-lines",
            mapCodeLinesToHits: ({ codeLines }) =>
              codeLines.flatMap((line, index) => {
                if (mapLineToSpawnPlacement({ line }) === "outside-code") return [];
                const span = codeLines.slice(index, index + 8).map((nearby) => nearby.code);
                if (
                  !span.some((nearby) => AMBIENT_ENVIRONMENT_PATTERN.test(nearby)) &&
                  span.some((nearby) => HERMETIC_ENVIRONMENT_PATTERN.test(nearby))
                )
                  return [];
                return bindings.map((binding) => ({
                  check: binding.address,
                  anchor: { line: index + 1, column: 0 },
                  snippet: line.source.trim(),
                }));
              }),
          },
        };
      },
      readHits: () => ({ outcome: "ok", value: [] }),
    },
  }),
};
