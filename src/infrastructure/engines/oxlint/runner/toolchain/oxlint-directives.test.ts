import { assert, describe, expect, it, vi } from "vitest";

import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import type { runOxlintProcess } from "./oxlint-diagnostics.ts";
import { createDisableInspection } from "./oxlint-directives.ts";

describe("createSourcesWithoutDisables", () => {
  it("blanks a disable marker in a copy while retaining source positions", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const source = Buffer.from("// oxlint-disable\nconst value = 1;");
    const run = vi.fn<typeof runOxlintProcess>().mockReturnValue({
      outcome: "ok",
      value: [
        {
          filename: "sources/0/value.ts",
          message: "Unused oxlint-disable directive",
          labels: [{ span: { offset: 0, line: 1, length: 17 } }],
        },
      ],
    });
    const inspection = createDisableInspection(run);

    const changed = inspection.createSourcesWithoutDisables({
      cli: "/oxlint",
      folder: repoRoot.value,
      files: ["sources/0/value.ts"],
      config: "/config/disable-inspection.json",
      targets: ["sources/0/value.ts"],
      sources: new Map([["sources/0/value.ts", source]]),
    });

    const sourceText = source.toString();

    expect(changed).toEqual({
      outcome: "ok",
      value: new Map([["sources/0/value.ts", Buffer.from("//               \nconst value = 1;")]]),
    });
    expect(run).toHaveBeenCalledExactlyOnceWith({
      cli: "/oxlint",
      folder: "/repo",
      files: ["sources/0/value.ts"],
      config: "/config/disable-inspection.json",
      targets: ["sources/0/value.ts"],
      sources: new Map([["sources/0/value.ts", source]]),
      options: ["--report-unused-disable-directives"],
      rules: 0,
      purpose: "directive-discovery",
    });
    expect(sourceText).toBe("// oxlint-disable\nconst value = 1;");
  });
});

it("reports the unreadable file when discovering authored disables", () => {
  const repoRoot = createAbsoluteRoot("/repo");
  assert(repoRoot.outcome === "ok");
  const run = vi.fn<typeof runOxlintProcess>().mockReturnValue({
    outcome: "failed",
    error: {
      kind: "tool-failed",
      detail: {
        kind: "parser-text",
        parser: "oxlint",
        text: 'Failed to open file /repo/bad-encoding.ts with error "stream did not contain valid UTF-8"',
      },
    },
  });
  const inspection = createDisableInspection(run);

  const directives = inspection.read({
    cli: "/oxlint",
    folder: repoRoot.value,
    files: ["bad-encoding.ts"],
    config: "/config/disable-inspection.json",
    targets: ["bad-encoding.ts"],
    sources: new Map([["bad-encoding.ts", Buffer.from("// oxlint-disable")]]),
  });

  expect(directives).toEqual({
    outcome: "failed",
    error: {
      kind: "tool-failed",
      detail: {
        kind: "parser-text",
        parser: "oxlint",
        text: 'Failed to open file /repo/bad-encoding.ts with error "stream did not contain valid UTF-8"',
      },
    },
  });
});

it.each([
  {
    name: "a message about something else, with Oxlint's words",
    message: "Expected a semicolon",
    length: 17,
    fault: {
      kind: "oxlint-message-unplaced",
      file: "src/value.ts",
      message: { kind: "parser-text", parser: "oxlint", text: "Expected a semicolon" },
    },
  },
  {
    name: "a directive whose comment holds no disable",
    message: "Unused eslint-disable directive",
    length: 2,
    fault: { kind: "oxlint-directive-unknown", file: "src/value.ts" },
  },
])("fails as the tool on $name", ({ message, length, fault }) => {
  const repoRoot = createAbsoluteRoot("/repo");
  assert(repoRoot.outcome === "ok");
  const run = vi.fn<typeof runOxlintProcess>().mockReturnValue({
    outcome: "ok",
    value: [
      { filename: "src\\value.ts", message, labels: [{ span: { offset: 0, line: 1, length } }] },
    ],
  });
  const inspection = createDisableInspection(run);

  const directives = inspection.read({
    cli: "/oxlint",
    folder: repoRoot.value,
    files: ["src/value.ts"],
    config: "/config/disable-inspection.json",
    targets: ["src/value.ts"],
    sources: new Map([["src/value.ts", Buffer.from("// oxlint-disable")]]),
  });

  expect(directives).toEqual({
    outcome: "failed",
    error: { kind: "tool-failed", detail: fault },
  });
});
