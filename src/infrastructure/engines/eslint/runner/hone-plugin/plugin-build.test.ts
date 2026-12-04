import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../../../application/ports/file-system/file-text-port.ts";
import type { ModuleLoaderPort } from "../../../../../application/ports/host/module-loader-port.ts";
import { absoluteRootOf } from "../../../../../domain/repository/absolute-root-of.ts";
import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import { createDefaultFileTextPort } from "../../../../node/file-system/file-text-port.ts";
import { createDefaultModuleLoaderPort } from "../../../../node/modules/module-loader-port.ts";
import { createDefaultPathPort, createPathPort } from "../../../../node/path-port.ts";
import type { ReusedRulePort } from "../pieces/reused-rule-port.ts";
import type { ReusedRuleSourcesPort } from "../pieces/reused-rule-sources-port.ts";
import { RULE_WITHOUT_SOURCE } from "../pieces/rule-without-source.ts";
import { defaultEslintToolchainPeers } from "../toolchain/eslint-toolchain.ts";
import { createReusedRuleSourcesPort } from "../toolchain/reused-rule-sources.ts";
import type { PluginCheck } from "./check-rule-id.ts";
import { createPluginAt } from "./plugin-build.ts";

const SKIPPED_TESTS_CHECK: PluginCheck = {
  name: "skipped-tests",
  symptom: {
    name: "test-switched-off",
    title: "Test switched off",
    ruleSet: "hone",
  },
  engines: [{ name: "eslint" }],
};

const UNREADABLE_FILE_TEXT: FileTextPort = {
  read: (request) => ({
    outcome: "failed",
    error: { kind: "unreadable", path: request.path, detail: "ENOENT" },
  }),
  exists: () => "absent",
  write: (request) => ({
    outcome: "failed",
    error: { kind: "unwritable", path: request.path, detail: "EROFS" },
  }),
};

const UNLOADABLE_MODULES: ModuleLoaderPort = {
  load: async (request) => ({
    outcome: "failed",
    error: { kind: "module-unloadable", path: request.path, detail: "ENOENT" },
  }),
};

describe("createPluginAt", () => {
  it("fails with the failure text when no piece of the install holds a check rule", async () => {
    const built = await createPluginAt({
      checks: [SKIPPED_TESTS_CHECK],
      installRoot: absoluteRootOf("/install"),
      fileText: UNREADABLE_FILE_TEXT,
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      modules: UNLOADABLE_MODULES,
      reusedRuleSources: {
        read: vi.fn<ReusedRuleSourcesPort["read"]>().mockResolvedValue({
          outcome: "ok",
          value: { read: vi.fn<ReusedRulePort["read"]>() },
        }),
      },
    });

    expect(built).toEqual({
      outcome: "failed",
      error:
        "the check hone/test-switched-off#skipped-tests runs on ESLint, but no piece of this install holds its rule",
    });
  });

  it("builds a plugin holding the installed toolchain's rule for a piece that reuses it", async () => {
    const installRoot = absolutePathSchema.parse(`${import.meta.dirname}/../../../../../..`);

    const built = await createPluginAt({
      checks: [
        {
          name: "non-null-assertions",
          symptom: { name: "claimed-type", title: "Claimed type", ruleSet: "hone" },
          engines: [{ name: "eslint" }],
        },
      ],
      installRoot,
      fileText: createDefaultFileTextPort({}),
      path: createDefaultPathPort({}),
      modules: createDefaultModuleLoaderPort({}),
      reusedRuleSources: createReusedRuleSourcesPort(
        defaultEslintToolchainPeers({ installRoot, installForm: "source" }),
      ),
    });

    expect(built).toMatchObject({
      outcome: "ok",
      value: {
        rules: {
          "claimed-type#non-null-assertions": { create: expect.any(Function) },
        },
      },
    });
  });

  it.each([{ found: "not installed" }, { found: "7.18.0" }])(
    "builds a plugin whose typescript-eslint rules report nothing when the plugin is $found",
    async ({ found }) => {
      const installRoot = absolutePathSchema.parse(`${import.meta.dirname}/../../../../../..`);
      const read = vi
        .fn<ReusedRuleSourcesPort["read"]>()
        .mockResolvedValueOnce({
          outcome: "failed",
          error: {
            kind: "toolchain-unavailable",
            peers: [
              {
                packageName: "@typescript-eslint/eslint-plugin",
                peer: "optional",
                supported: "^8.73.0",
                found,
              },
            ],
          },
        })
        .mockResolvedValueOnce({
          outcome: "ok",
          value: { read: () => ({ outcome: "ok", value: RULE_WITHOUT_SOURCE }) },
        });

      const built = await createPluginAt({
        checks: [
          {
            name: "explicit-any",
            symptom: { name: "untyped-value", title: "Untyped value", ruleSet: "hone" },
            engines: [{ name: "eslint" }],
          },
        ],
        installRoot,
        fileText: createDefaultFileTextPort({}),
        path: createDefaultPathPort({}),
        modules: createDefaultModuleLoaderPort({}),
        reusedRuleSources: { read },
      });

      expect({ built, asked: read.mock.calls }).toMatchObject({
        built: {
          outcome: "ok",
          value: { rules: { "untyped-value#explicit-any": { create: expect.any(Function) } } },
        },
        asked: [[{ sources: ["eslint", "typescript-eslint"] }], [{ sources: ["eslint"] }]],
      });
    },
  );
});
