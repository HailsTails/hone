import { assert, describe, expect, it, onTestFinished, vi } from "vitest";

import { createAbsoluteRoot } from "../../../domain/repository/absolute-path.ts";
import { createDefaultPathPort } from "../path-port.ts";
import { createDefaultDirectoryTreePort } from "./directory-tree-port.ts";
import {
  createDefaultFileCreationPort,
  createFileCreationPort,
  type FileCreationSurface,
} from "./file-creation-port.ts";
import { createDefaultFileTextPort } from "./file-system-port.ts";
import { createTemporaryDirectoryOutside } from "./temporary-directory-port.ts";

const FILE = "/repo/hone.eslint.mjs";

describe("createFileCreationPort", () => {
  it("creates the file through the surface, which refuses a name already taken", () => {
    const file = createAbsoluteRoot(FILE);
    assert(file.outcome === "ok");
    const createExclusively = vi.fn<FileCreationSurface["createExclusively"]>();

    const created = createFileCreationPort({ surface: { createExclusively } }).createNew({
      path: file.value,
      text: "projection",
    });

    expect(created).toEqual({ outcome: "ok", value: undefined });
    expect(createExclusively).toHaveBeenCalledWith({ path: file.value, text: "projection" });
  });

  it("reports any other refusal as uncreatable with its detail", () => {
    const file = createAbsoluteRoot(FILE);
    assert(file.outcome === "ok");
    const createExclusively = vi
      .fn<FileCreationSurface["createExclusively"]>()
      .mockThrow(new Error("EACCES: permission denied"));

    const created = createFileCreationPort({ surface: { createExclusively } }).createNew({
      path: file.value,
      text: "projection",
    });

    expect(created).toEqual({
      outcome: "failed",
      error: {
        kind: "uncreatable",
        path: file.value,
        detail: { kind: "parser-text", parser: "node", text: "EACCES: permission denied" },
      },
    });
  });
});

describe("createDefaultFileCreationPort", () => {
  it("reports a name already taken as already existing, from the code Node refuses it with", () => {
    const path = createDefaultPathPort({});
    const testFolder = path.resolve({ path: import.meta.dirname });
    assert(testFolder.outcome === "ok");
    const scratch = createTemporaryDirectoryOutside({ outside: testFolder.value });
    assert(scratch.outcome === "ok");
    onTestFinished(() => {
      createDefaultDirectoryTreePort().remove({ path: scratch.value });
    });
    const file = path.resolve({ path: `${scratch.value}/taken.txt` });
    assert(file.outcome === "ok");
    const written = createDefaultFileTextPort({}).write({ path: file.value, text: "taken" });
    assert(written.outcome === "ok");

    const created = createDefaultFileCreationPort().createNew({
      path: file.value,
      text: "projection",
    });

    expect(created).toEqual({
      outcome: "failed",
      error: { kind: "already-exists", path: file.value },
    });
  });
});
