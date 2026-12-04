import type { TestFiles } from "../../../../../domain/settings/test-files.ts";
import { type CodeLine, createCodeLines } from "../../runner/pieces/code-text.ts";
import { fileRoleOf, folderScope } from "../../runner/pieces/source-scope.ts";
import type { WalkerPiece } from "../../runner/pieces/walker-piece.ts";

const TEST_EXTENSION = /\.(?:tsx?|mjs|js)$/;

const testFileEligibility = (request: {
  readonly file: string;
  readonly testFiles: TestFiles;
}): "eligible" | "skipped" =>
  folderScope(request) === "authored" &&
  TEST_EXTENSION.test(request.file) &&
  fileRoleOf(request) === "test"
    ? "eligible"
    : "skipped";

const GIT_SPAWN_PATTERN =
  /\b(?:spawnSync|spawn|execFileSync|execFile|execSync|exec|execa|execaSync)\s*\(\s*(?:"git"|'git'|`git`)/g;
const HERMETIC_ENVIRONMENT_PATTERN =
  /\benv\s*:\s*[^,\n]*\b(?:hermeticGitEnvironment|withoutInheritedGitBindings|environment)\b/;
const AMBIENT_ENVIRONMENT_PATTERN = /\benv\s*:\s*[^,\n]*\bprocess\.env\b/;

const gitSpawnPlacement = (request: { readonly line: CodeLine }): "in-code" | "outside-code" =>
  [...request.line.source.matchAll(GIT_SPAWN_PATTERN)].some(
    (spawn) => request.line.code[spawn.index] === request.line.source[spawn.index],
  )
    ? "in-code"
    : "outside-code";

export const check: WalkerPiece = {
  prepare: ({ bindings, repository, syntaxApi }) => ({
    outcome: "ok",
    value: {
      prepareFile: ({ file }) => {
        if (testFileEligibility({ file, testFiles: repository.testFiles }) === "skipped") {
          return { outcome: "ok", value: { kind: "skipped" } };
        }
        return {
          outcome: "ok",
          value: {
            kind: "syntax",
            begin: ({ sourceFile }) => ({
              finish: () => {
                const lines = createCodeLines({ sourceFile, syntaxApi });
                return lines.flatMap((line, index) => {
                  if (gitSpawnPlacement({ line }) === "outside-code") return [];
                  const span = lines.slice(index, index + 8).map((nearby) => nearby.code);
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
                });
              },
            }),
          },
        };
      },
      finish: () => ({ outcome: "ok", value: [] }),
    },
  }),
};
