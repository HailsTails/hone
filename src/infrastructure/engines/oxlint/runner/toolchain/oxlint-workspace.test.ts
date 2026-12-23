import { assert, describe, expect, it, onTestFinished } from "vitest";

import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import { createDefaultDirectoryTreePort } from "../../../../node/file-system/directory-tree-port.ts";
import { createDefaultFileTextPort } from "../../../../node/file-system/file-system-port.ts";
import { createTemporaryDirectoryOutside } from "../../../../node/file-system/temporary-directory-port.ts";
import {
  mapWorkspaceFailureToRunnerFailure,
  writeWorkspaceFile,
  writeWorkspaceFolder,
} from "./oxlint-workspace.ts";

describe("writeWorkspaceFile", () => {
  it("writes the contents and gives back where the file is", () => {
    const outside = absolutePathSchema.parse(import.meta.dirname);
    const folder = createTemporaryDirectoryOutside({ outside });
    assert(folder.outcome === "ok");
    onTestFinished(() => {
      createDefaultDirectoryTreePort().remove({ path: folder.value });
    });

    const written = writeWorkspaceFile({
      folder: folder.value,
      file: "value.ts",
      contents: "const answer = 42;",
    });

    assert(written.outcome === "ok");
    const read = createDefaultFileTextPort({}).read({ path: written.value });

    expect(written.value).toMatch(/[/\\]value\.ts$/u);
    expect(read).toEqual({ outcome: "ok", value: "const answer = 42;" });
  });

  it("fails as the tool, naming the file, when its folder is not there", () => {
    const folder = absolutePathSchema.parse(`${import.meta.dirname}/absent-folder`);

    const written = writeWorkspaceFile({ folder, file: "value.ts", contents: "" });

    expect(written).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "oxlint-workspace-file-unwritten",
          path: expect.stringMatching(/absent-folder[/\\]value\.ts$/u),
          detail: {
            kind: "parser-text",
            parser: "node",
            text: expect.stringMatching(/\bENOENT\b/u),
          },
        },
      },
    });
  });
});

describe("writeWorkspaceFolder", () => {
  it("creates the folder a file goes in, so the file can be written", () => {
    const outside = absolutePathSchema.parse(import.meta.dirname);
    const folder = createTemporaryDirectoryOutside({ outside });
    assert(folder.outcome === "ok");
    onTestFinished(() => {
      createDefaultDirectoryTreePort().remove({ path: folder.value });
    });
    const file = "sources/0/value.ts";

    const created = writeWorkspaceFolder({ folder: folder.value, file });
    const written = writeWorkspaceFile({ folder: folder.value, file, contents: "" });

    expect(created).toEqual({
      outcome: "ok",
      value: expect.stringMatching(/[/\\]sources[/\\]0$/u),
    });
    expect(written.outcome).toBe("ok");
  });

  it("fails as the tool, naming the folder, when a file stands in its place", () => {
    const folder = absolutePathSchema.parse(import.meta.dirname);

    const created = writeWorkspaceFolder({ folder, file: "oxlint-workspace.ts/0/value.ts" });

    expect(created).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "oxlint-workspace-folder-uncreated",
          path: expect.stringMatching(/oxlint-workspace\.ts[/\\]0$/u),
          detail: {
            kind: "parser-text",
            parser: "node",
            text: expect.stringMatching(/\b(?:ENOTDIR|ENOENT|EEXIST)\b/u),
          },
        },
      },
    });
  });
});

describe("mapWorkspaceFailureToRunnerFailure", () => {
  it("fails as the tool with the temporary folder's own failure", () => {
    const mapped = mapWorkspaceFailureToRunnerFailure({
      failure: {
        kind: "temporary-directory-failed",
        failure: {
          kind: "unremoved",
          path: "/tmp/hone-1",
          detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
        },
      },
    });

    expect(mapped).toEqual({
      outcome: "failed",
      error: {
        kind: "tool-failed",
        detail: {
          kind: "temporary-directory-failed",
          failure: {
            kind: "unremoved",
            path: "/tmp/hone-1",
            detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
          },
        },
      },
    });
  });

  it("passes the runner's own failure on as it is", () => {
    const mapped = mapWorkspaceFailureToRunnerFailure({
      failure: { kind: "tool-failed", detail: { kind: "oxlint-silent-exit", status: 3 } },
    });

    expect(mapped).toEqual({
      outcome: "failed",
      error: { kind: "tool-failed", detail: { kind: "oxlint-silent-exit", status: 3 } },
    });
  });
});
