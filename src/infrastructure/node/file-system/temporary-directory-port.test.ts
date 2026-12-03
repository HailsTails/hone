import { assert, expect, it, onTestFinished } from "vitest";

import { createDefaultPathPort } from "../path-port.ts";
import { createDefaultDirectoryTreePort } from "./directory-tree-port.ts";
import { createDefaultFileTextPort } from "./file-system-port.ts";
import {
  createFreshDirectory,
  createTemporaryDirectoryOutside,
  withTemporaryDirectory,
} from "./temporary-directory-port.ts";

it("creates a fresh directory under its parent, named by its prefix", () => {
  const root = createDefaultPathPort({}).resolve({ path: import.meta.dirname });
  assert(root.outcome === "ok");
  const parent = createTemporaryDirectoryOutside({ outside: root.value });
  assert(parent.outcome === "ok");
  const directories = createDefaultDirectoryTreePort({});
  onTestFinished(() => {
    directories.remove({ path: parent.value });
  });

  const first = createFreshDirectory({ parent: parent.value, prefix: ".scratch-" });
  const second = createFreshDirectory({ parent: parent.value, prefix: ".scratch-" });

  assert(first.outcome === "ok" && second.outcome === "ok");
  expect(first.value).not.toBe(second.value);
  expect(directories.list({ path: parent.value })).toEqual({
    outcome: "ok",
    value: [
      { path: expect.stringMatching(/^\.scratch-/), name: expect.any(String), kind: "directory" },
      { path: expect.stringMatching(/^\.scratch-/), name: expect.any(String), kind: "directory" },
    ],
  });
});

it("refuses a fresh directory under a parent that is not there", () => {
  const root = createDefaultPathPort({}).resolve({ path: import.meta.dirname });
  assert(root.outcome === "ok");

  const created = createFreshDirectory({ parent: `${root.value}/absent-parent`, prefix: "x-" });

  expect(created).toEqual({ outcome: "failed", error: { detail: expect.any(String) } });
});

it("leaves an allocated directory for its caller to remove", () => {
  const root = createDefaultPathPort({}).resolve({ path: import.meta.dirname });
  assert(root.outcome === "ok");
  const text = createDefaultFileTextPort({});
  const directories = createDefaultDirectoryTreePort({});

  const allocated = createTemporaryDirectoryOutside({ outside: root.value });

  assert(allocated.outcome === "ok");
  onTestFinished(() => {
    directories.remove({ path: allocated.value });
  });
  expect(text.exists({ path: allocated.value })).toBe("present");
});

it("removes the temporary directory after use", () => {
  const root = createDefaultPathPort({}).resolve({ path: import.meta.dirname });
  assert(root.outcome === "ok");
  const text = createDefaultFileTextPort({});
  const temporary = withTemporaryDirectory({
    outside: root.value,
    use: (folder) => ({ folder, during: text.exists({ path: folder }) }),
  });

  expect(temporary.during).toBe("present");
  expect(text.exists({ path: temporary.folder })).toBe("absent");
});
