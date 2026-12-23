import { assert, expect, it, vi } from "vitest";

import type { ModuleLoaderPort } from "../../../../application/ports/host/module-loader-port.ts";
import { createAbsoluteRoot } from "../../../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../domain/rule-set/create-edition.ts";
import { createPathPort } from "../../../node/path-port.ts";
import { createLandingReaders } from "./landing-readers.ts";

it.each([
  {
    returned: { comments: [{ text: "// a", line: 1, column: 1 }], exceptions: [] },
    read: {
      outcome: "ok",
      value: { comments: [{ text: "// a", line: 1, column: 1 }], exceptions: [] },
    },
  },
  {
    returned: { comments: [{ text: "// a" }], exceptions: [] },
    read: { outcome: "failed", error: "unread" },
  },
])(
  "loads the installed walker runner's landing reader and checks the shape of what it reads",
  async ({ returned, read }) => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const order = createRepoPath("src/order.ts");
    assert(order.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const walkerBinding = {
      address: "claimed-type#unlisted-cast-site",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/walker/claimed-type/unlisted-cast-site",
      settings: { module: "piece.ts", escapingDirectives: ["@ts-nocheck"] },
      settingValues: {},
      edition: firstEdition.value,
    } as const;
    const readLanding = vi.fn().mockReturnValue(returned);
    const loadLandingDirectives = vi.fn().mockResolvedValue({ outcome: "ok", value: readLanding });
    const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
      outcome: "ok",
      value: { loadLandingDirectives },
    });
    const readers = createLandingReaders({
      modules: { load },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      installRoot: installRoot.value,
      moduleExtension: ".js",
    });
    const loaded = await readers.loadWalker({ bindings: [walkerBinding] });
    assert(loaded.outcome === "ok");

    const landing = loaded.value({ file: order.value, text: "// a\n" });

    expect({
      landing,
      loadedFrom: load.mock.calls,
      loadedWith: loadLandingDirectives.mock.calls,
    }).toEqual({
      landing: read,
      loadedFrom: [[{ path: "/install/src/infrastructure/engines/walker/runner/runner.js" }]],
      loadedWith: [[{ bindings: [walkerBinding] }]],
    });
  },
);

it("loads the installed ESLint runner's landing reader, giving a reading it cannot attribute as unread", async () => {
  const installRoot = createAbsoluteRoot("/install");
  assert(installRoot.outcome === "ok");
  const order = createRepoPath("src/order.ts");
  assert(order.outcome === "ok");
  const load = vi.fn<ModuleLoaderPort["load"]>().mockResolvedValue({
    outcome: "ok",
    value: {
      mapLandingToEslintDirectives: vi
        .fn()
        .mockReturnValue({ outcome: "failed", error: "unattributed" }),
    },
  });
  const readers = createLandingReaders({
    modules: { load },
    path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
    installRoot: installRoot.value,
    moduleExtension: ".js",
  });
  const loaded = await readers.loadEslint();
  assert(loaded.outcome === "ok");

  const landing = loaded.value({
    file: order.value,
    comments: [],
    bindings: [],
    checks: [],
  });

  expect({ landing, loadedFrom: load.mock.calls }).toEqual({
    landing: { outcome: "failed", error: "unread" },
    loadedFrom: [[{ path: "/install/src/infrastructure/engines/eslint/runner/runner.js" }]],
  });
});

it.each([
  {
    namespace: {},
    failure: {
      kind: "runner-invalid",
      mechanism: "walker",
      fault: {
        kind: "module-refused",
        fields: [
          { kind: "field-refused", path: ["loadLandingDirectives"], refusal: { kind: "missing" } },
        ],
      },
    },
  },
  {
    namespace: { loadLandingDirectives: vi.fn().mockRejectedValue(new Error("compiler missing")) },
    failure: {
      kind: "runner-failed",
      mechanism: "walker",
      failures: [
        {
          kind: "runner-invalid-output",
          detail: { kind: "call-threw", detail: "compiler missing" },
        },
      ],
    },
  },
])(
  "preserves the reason an installed Walker reader cannot load",
  async ({ namespace, failure }) => {
    const installRoot = createAbsoluteRoot("/install");
    assert(installRoot.outcome === "ok");
    const load = vi
      .fn<ModuleLoaderPort["load"]>()
      .mockResolvedValue({ outcome: "ok", value: namespace });
    const readers = createLandingReaders({
      modules: { load },
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
      installRoot: installRoot.value,
      moduleExtension: ".js",
    });

    const loaded = await readers.loadWalker({ bindings: [] });

    expect(loaded).toEqual({ outcome: "failed", error: failure });
  },
);
