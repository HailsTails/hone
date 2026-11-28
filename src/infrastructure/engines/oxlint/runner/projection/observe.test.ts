import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import { absoluteRootOf } from "../../../../../domain/repository/absolute-root-of.ts";
import { repoPathOf } from "../../../../../domain/repository/repo-path-of.ts";
import { editionOf } from "../../../../../domain/rule-set/edition-of.ts";
import { TOOL_IDENTITY } from "../../../../../domain/rule-set/tool-identity.ts";
import { bindCheck } from "../../../../../domain/runner/check-binding.ts";
import type { runConfiguredOxlint } from "../toolchain/configured-oxlint.ts";
import { observeProjection } from "./observe.ts";

describe("observeProjection", () => {
  it("refuses a stale package projection even when the package has no checked files", () => {
    const file = repoPathOf("packages/app/hone.oxlint.json");
    const configured = vi.fn<typeof runConfiguredOxlint>();

    const observation = observeProjection({
      scope: {
        folder: "packages/app",
        file,
        config: repoPathOf("packages/app/.oxlintrc.json"),
        files: [],
        generated: { kind: "write", file, text: "{}\n" },
      },
      repoRoot: absoluteRootOf("/repo"),
      rules: [],
      fileText: {
        exists: vi.fn<FileTextPort["exists"]>(),
        read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: "{}" }),
      },
      resolveCli: vi.fn(),
      disableConfiguration: "/install/disable-inspection.json",
      configured,
    });

    expect(observation).toMatchObject({ outcome: "ok", value: { state: "out-of-date", file } });
    expect(configured).not.toHaveBeenCalled();
  });

  it("withholds measurement for the selected file and check in a package's native suppressions", () => {
    const projection = repoPathOf("packages/app/hone.oxlint.json");
    const file = repoPathOf("packages/app/src/value.ts");
    const check = "positional-parameters#parameter-count";
    const binding = bindCheck({
      ruleSet: TOOL_IDENTITY.ownRuleSet,
      engine: "oxlint",
      address: check,
      anchor: { kind: "keyword", keyword: "function" },
      edition: editionOf("1"),
      pieceRoot: "/installed/parameter-count",
      settings: { rule: "eslint/max-params" },
      checkSettings: {},
    });
    const configured = vi.fn<typeof runConfiguredOxlint>().mockReturnValue({
      outcome: "ok",
      value: { state: "included", linted: ["src/value.ts"], sites: [], disables: [] },
    });
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValueOnce({ outcome: "ok", value: "{}\n" })
      .mockReturnValueOnce({ outcome: "ok", value: "export const value = 1;" })
      .mockReturnValueOnce({ outcome: "ok", value: '{"src/value.ts":{"max-params":{"count":1}}}' });

    const observation = observeProjection({
      scope: {
        folder: "packages/app",
        file: projection,
        config: repoPathOf("packages/app/.oxlintrc.json"),
        files: [file],
        generated: { kind: "write", file: projection, text: "{}\n" },
      },
      repoRoot: absoluteRootOf("C:/repo"),
      rules: [{ binding, rule: { kind: "native", id: "eslint/max-params", options: [] } }],
      fileText: {
        read,
        exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
      },
      resolveCli: vi.fn().mockReturnValue({ outcome: "ok", value: "/oxlint" }),
      disableConfiguration: "/install/disable-inspection.json",
      configured,
    });

    expect(observation).toEqual({
      outcome: "ok",
      value: {
        state: "current",
        file: projection,
        hits: [],
        measured: [],
        nativeExceptions: [
          {
            kind: "suppression-entry",
            file,
            check,
            location: "packages/app/oxlint-suppressions.json",
          },
        ],
      },
    });
  });
});
