import { assert, describe, expect, it } from "vitest";

import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import {
  mapDiagnosticsToSites,
  readOxlintDiagnostics,
  readOxlintJson,
  runOxlintProcess,
} from "./oxlint-diagnostics.ts";

describe("runOxlintProcess", () => {
  it("measures the named file with the explicitly selected configuration", () => {
    const folder = absolutePathSchema.parse(import.meta.dirname);
    const cli = `${import.meta.dirname}/../../../../../../node_modules/oxlint/bin/oxlint`;

    const diagnostics = runOxlintProcess({
      cli,
      folder,
      config: "disable-inspection.json",
      targets: ["oxlint-diagnostics.ts"],
      files: ["oxlint-diagnostics.ts"],
      rules: 0,
      options: [],
      purpose: "lint",
    });

    expect(diagnostics).toEqual({ outcome: "ok", value: [] });
  });

  it("fails as the tool with the launch error when Oxlint cannot start", () => {
    const folder = absolutePathSchema.parse("/absent-folder-for-an-oxlint-launch");

    const diagnostics = runOxlintProcess({
      cli: "oxlint",
      folder,
      config: "disable-inspection.json",
      targets: ["oxlint-diagnostics.ts"],
      files: ["oxlint-diagnostics.ts"],
      rules: 0,
      options: [],
      purpose: "lint",
    });

    expect(diagnostics).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "oxlint-run-failed",
          failure: {
            kind: "launch-failed",
            parserText: {
              kind: "parser-text",
              parser: "node",
              text: expect.stringMatching(/ENOENT$/),
            },
            stdout: "",
            stderr: "",
          },
        },
      },
    });
  });

  it("fails as the tool when Oxlint measured fewer rules than it was asked for", () => {
    const folder = absolutePathSchema.parse(import.meta.dirname);
    const cli = `${import.meta.dirname}/../../../../../../node_modules/oxlint/bin/oxlint`;

    const diagnostics = runOxlintProcess({
      cli,
      folder,
      config: "disable-inspection.json",
      targets: ["oxlint-diagnostics.ts"],
      files: ["oxlint-diagnostics.ts"],
      rules: 1,
      options: [],
      purpose: "lint",
    });

    expect(diagnostics).toEqual({
      outcome: "failed",
      error: { kind: "tool-failed", detail: { kind: "oxlint-request-unmeasured" } },
    });
  });
});

describe("readOxlintJson", () => {
  it("reads the JSON Oxlint wrote", () => {
    const text = '{"diagnostics":[]}';

    const read = readOxlintJson({ text, output: "configuration" });

    expect(read).toEqual({ outcome: "ok", value: { diagnostics: [] } });
  });

  it("reports the text Oxlint wrote in place of JSON", () => {
    const text = "  Failed to parse oxlint configuration file.\n";

    const read = readOxlintJson({ text, output: "configuration" });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "parser-text",
          parser: "oxlint",
          text: "Failed to parse oxlint configuration file.",
        },
      },
    });
  });

  it("keeps the first 2000 characters of a long text Oxlint wrote in place of JSON", () => {
    const kept =
      "01234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890123456789";
    const text = `${kept}tail`;

    const read = readOxlintJson({ text, output: "configuration" });

    expect(read).toEqual({
      outcome: "failed",
      error: { kind: "tool-failed", detail: { kind: "parser-text", parser: "oxlint", text: kept } },
    });
  });

  it("names what is missing when Oxlint wrote nothing", () => {
    const text = " \n";

    const read = readOxlintJson({ text, output: "configuration" });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { kind: "oxlint-output-empty", output: "configuration" },
      },
    });
  });
});

describe("readOxlintDiagnostics", () => {
  it("keeps unused suppressions only for ordinary lint diagnostics", () => {
    const input = `{
      "diagnostics": [
        {
          "filename": "src/new.ts",
          "code": "typescript(no-explicit-any)",
          "message": "Unexpected any",
          "labels": [{"span": {"offset": 13, "line": 1, "length": 3}}]
        },
        {
          "filename": "",
          "message": "There are new violations not covered by the suppressions file.",
          "labels": []
        },
        {"filename": "", "message": "There are suppressions that do not occur anymore.", "labels": []},
        {"filename": "", "message": "Could not read the project", "labels": []}
      ],
      "number_of_files": 3,
      "number_of_rules": 1
    }`;

    const finding = {
      filename: "src/new.ts",
      code: "typescript(no-explicit-any)",
      message: "Unexpected any",
      labels: [{ span: { offset: 13, line: 1, length: 3 } }],
    };
    const unused = {
      filename: "",
      message: "There are suppressions that do not occur anymore.",
      labels: [],
    };
    const unknown = { filename: "", message: "Could not read the project", labels: [] };

    const lint = readOxlintDiagnostics({ text: input, purpose: "lint" });
    const raw = readOxlintDiagnostics({ text: input, purpose: "raw-measurement" });
    const directives = readOxlintDiagnostics({ text: input, purpose: "directive-discovery" });

    assert(lint.outcome === "ok");
    assert(raw.outcome === "ok");
    assert(directives.outcome === "ok");
    expect(lint.value.diagnostics).toEqual([finding, unused, unknown]);
    expect(raw.value.diagnostics).toEqual([finding, unknown]);
    expect(directives.value.diagnostics).toEqual([finding, unknown]);
  });

  it("keeps the help a diagnostic carries", () => {
    const text =
      '{"diagnostics":[{"filename":"tsconfig.json","code":"typescript(tsconfig-error)","message":"Invalid tsconfig","help":"Option baseUrl is removed","labels":[]}],"number_of_files":1,"number_of_rules":1}';

    const read = readOxlintDiagnostics({ text, purpose: "raw-measurement" });

    assert(read.outcome === "ok");
    expect(read.value.diagnostics).toEqual([
      {
        filename: "tsconfig.json",
        code: "typescript(tsconfig-error)",
        message: "Invalid tsconfig",
        help: "Option baseUrl is removed",
        labels: [],
      },
    ]);
  });

  it("reports Oxlint's file-open reason when the diagnostic has no filename field", () => {
    const output = `{
      "diagnostics": [{
        "message": "Failed to open file src/bad-encoding.ts with error \\"stream did not contain valid UTF-8\\"",
        "severity": "error",
        "labels": []
      }],
      "number_of_files": 1,
      "number_of_rules": 1
    }`;

    const read = readOxlintDiagnostics({ text: output, purpose: "lint" });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "parser-text",
          parser: "oxlint",
          text: 'Failed to open file src/bad-encoding.ts with error "stream did not contain valid UTF-8"',
        },
      },
    });
  });

  it("keeps the tool's explanation when plugin setup fails before JSON output", () => {
    const output = "Failed to setup JS plugin options:\nRule does not accept options";

    const read = readOxlintDiagnostics({ text: output, purpose: "lint" });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "parser-text",
          parser: "oxlint",
          text: "Failed to setup JS plugin options:\nRule does not accept options",
        },
      },
    });
  });

  it("says Oxlint returned no diagnostics when it wrote nothing", () => {
    const read = readOxlintDiagnostics({ text: "", purpose: "lint" });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: { kind: "oxlint-output-empty", output: "diagnostics" },
      },
    });
  });

  it("names the refused field of JSON that is not Oxlint's diagnostics", () => {
    const read = readOxlintDiagnostics({
      text: '{"diagnostics":[],"number_of_files":"one","number_of_rules":1}',
      purpose: "lint",
    });

    expect(read).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "oxlint-output-refused",
          output: "diagnostics",
          fields: [
            {
              kind: "field-refused",
              path: ["number_of_files"],
              refusal: { kind: "wrong-type", type: "number" },
            },
          ],
        },
      },
    });
  });
});

describe("mapDiagnosticsToSites", () => {
  it("maps a byte span on a later line to its column on that line and its text", () => {
    const sites = mapDiagnosticsToSites({
      diagnostics: [
        {
          filename: "sources/0/value.ts",
          message: "Unexpected any",
          code: "typescript(no-explicit-any)",
          labels: [{ span: { offset: 35, line: 2, length: 10 } }],
        },
      ],
      files: ["sources/0/value.ts"],
      sources: [
        { fileName: "src/value.ts", source: "const first = 1;\nconst é = 1; let item_count = 0;" },
      ],
      rules: ["typescript/no-explicit-any"],
    });

    expect(sites).toEqual({
      outcome: "ok",
      value: [
        {
          rule: "typescript/no-explicit-any",
          index: 0,
          line: 2,
          column: 18,
          spanText: "item_count",
        },
      ],
    });
  });

  it.each([
    {
      name: "the source's own name when the file was asked for",
      filename: "sources/0/value.ts",
      file: "src/value.ts",
    },
    {
      name: "Oxlint's name for a file that was not asked for",
      filename: "sources/9/other.ts",
      file: "sources/9/other.ts",
    },
  ])("gives a message with no place and $name", ({ filename, file }) => {
    const sites = mapDiagnosticsToSites({
      diagnostics: [{ filename, message: "Expected a semicolon", labels: [] }],
      files: ["sources/0/value.ts"],
      sources: [{ fileName: "src/value.ts", source: "const value = 1" }],
      rules: ["typescript/no-explicit-any"],
    });

    expect(sites).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "oxlint-message-unplaced",
          file,
          message: { kind: "parser-text", parser: "oxlint", text: "Expected a semicolon" },
        },
      },
    });
  });
});
