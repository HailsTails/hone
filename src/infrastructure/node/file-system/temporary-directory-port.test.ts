import { assert, expect, it, onTestFinished, vi } from "vitest";

import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import { absolutePathSchema } from "../../content-files/absolute-path.ts";
import { createDefaultPathPort } from "../path-port.ts";
import { createDefaultDirectoryTreePort } from "./directory-tree-port.ts";
import { createDefaultFileRemovalPort, createDefaultFileTextPort } from "./file-system-port.ts";
import {
  createFreshDirectory,
  createTemporaryDirectoryOutside,
  runInFreshDirectory,
  runInTemporaryDirectory,
} from "./temporary-directory-port.ts";

it("creates a fresh directory under its parent, named by its prefix", () => {
  const path = createDefaultPathPort({});
  const root = path.resolve({ path: import.meta.dirname });
  assert(root.outcome === "ok");
  const parent = createTemporaryDirectoryOutside({ outside: root.value });
  assert(parent.outcome === "ok");
  const directories = createDefaultDirectoryTreePort();
  onTestFinished(() => {
    directories.remove({ path: parent.value });
  });

  const first = createFreshDirectory({ parent: parent.value, prefix: ".scratch-" });
  const second = createFreshDirectory({ parent: parent.value, prefix: ".scratch-" });

  assert(first.outcome === "ok");
  assert(second.outcome === "ok");
  const firstPlace = path.relative({ from: parent.value, to: first.value });
  const secondPlace = path.relative({ from: parent.value, to: second.value });
  const firstListed = directories.list({ path: first.value });
  const secondListed = directories.list({ path: second.value });
  const listed = directories.list({ path: parent.value });

  expect(first.value).not.toBe(second.value);
  expect(firstPlace).toEqual({
    relation: "within-root",
    path: expect.stringMatching(/^\.scratch-[^/\\]+$/),
  });
  expect(secondPlace).toEqual({
    relation: "within-root",
    path: expect.stringMatching(/^\.scratch-[^/\\]+$/),
  });
  expect(firstListed).toEqual({ outcome: "ok", value: [] });
  expect(secondListed).toEqual({ outcome: "ok", value: [] });
  expect(listed).toEqual({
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
  const parent = absolutePathSchema.parse(`${root.value}/absent-parent`);

  const created = createFreshDirectory({ parent, prefix: "x-" });

  expect(created).toEqual({
    outcome: "failed",
    error: {
      kind: "temporary-directory-failed",
      failure: { kind: "parser-text", parser: "node", text: expect.stringMatching(/\bENOENT\b/u) },
    },
  });
});

it("leaves an allocated directory for its caller to remove", () => {
  const root = createDefaultPathPort({}).resolve({ path: import.meta.dirname });
  assert(root.outcome === "ok");
  const text = createDefaultFileTextPort({});
  const directories = createDefaultDirectoryTreePort();

  const allocated = createTemporaryDirectoryOutside({ outside: root.value });

  assert(allocated.outcome === "ok");
  onTestFinished(() => {
    directories.remove({ path: allocated.value });
  });
  const existence = text.exists({ path: allocated.value });

  expect(existence).toBe("present");
});

it("refuses a temporary directory inside the folder it must stay outside", () => {
  const path = createDefaultPathPort({});
  const root = path.resolve({ path: import.meta.dirname });
  assert(root.outcome === "ok");
  const allocated = createTemporaryDirectoryOutside({ outside: root.value });
  assert(allocated.outcome === "ok");
  onTestFinished(() => {
    createDefaultDirectoryTreePort().remove({ path: allocated.value });
  });
  const temporaryRoot = absolutePathSchema.parse(path.directoryOf({ path: allocated.value }));

  const refused = createTemporaryDirectoryOutside({ outside: temporaryRoot });

  expect(refused).toEqual({
    outcome: "failed",
    error: {
      kind: "temporary-directory-failed",
      failure: { kind: "inside-repository" },
    },
  });
});

it("gives back what its use gives back and removes the temporary directory after use", () => {
  const root = createDefaultPathPort({}).resolve({ path: import.meta.dirname });
  assert(root.outcome === "ok");
  const text = createDefaultFileTextPort({});
  const use = vi
    .fn<(folder: AbsolutePath) => Result<"used", { readonly kind: "tool-failed" }>>()
    .mockReturnValueOnce({ outcome: "ok", value: "used" });

  const temporary = runInTemporaryDirectory({ outside: root.value, use });
  const call = use.mock.lastCall;
  assert.isDefined(call);
  const existence = text.exists({ path: call[0] });

  expect(temporary).toEqual({ outcome: "ok", value: "used" });
  expect(existence).toBe("absent");
});

it("gives back the failure its use gives back and still removes the temporary directory", () => {
  const root = createDefaultPathPort({}).resolve({ path: import.meta.dirname });
  assert(root.outcome === "ok");
  const text = createDefaultFileTextPort({});
  const use = vi
    .fn<(folder: AbsolutePath) => Result<"used", { readonly kind: "tool-failed" }>>()
    .mockReturnValueOnce({ outcome: "failed", error: { kind: "tool-failed" } });

  const temporary = runInTemporaryDirectory({ outside: root.value, use });
  const call = use.mock.lastCall;
  assert.isDefined(call);
  const existence = text.exists({ path: call[0] });

  expect(temporary).toEqual({ outcome: "failed", error: { kind: "tool-failed" } });
  expect(existence).toBe("absent");
});

it("gives a use that throws as a temporary directory failure and still removes the directory", () => {
  const root = createDefaultPathPort({}).resolve({ path: import.meta.dirname });
  assert(root.outcome === "ok");
  const text = createDefaultFileTextPort({});
  const use = vi
    .fn<(folder: AbsolutePath) => Result<"used", { readonly kind: "tool-failed" }>>()
    .mockThrowOnce(new RangeError("the use stopped"));

  const temporary = runInTemporaryDirectory({ outside: root.value, use });
  const [call] = use.mock.calls;
  assert.isDefined(call);
  const [folder] = call;
  const existence = text.exists({ path: folder });

  expect(temporary).toEqual({
    outcome: "failed",
    error: {
      kind: "temporary-directory-failed",
      failure: { kind: "use-threw", text: "the use stopped" },
    },
  });
  expect(existence).toBe("absent");
});

it("uses a fresh directory under the parent it is given and removes it after use", () => {
  const path = createDefaultPathPort({});
  const root = path.resolve({ path: import.meta.dirname });
  assert(root.outcome === "ok");
  const parent = createTemporaryDirectoryOutside({ outside: root.value });
  assert(parent.outcome === "ok");
  const directories = createDefaultDirectoryTreePort();
  onTestFinished(() => {
    directories.remove({ path: parent.value });
  });
  const use = vi
    .fn<(folder: AbsolutePath) => Result<"used", { readonly kind: "tool-failed" }>>()
    .mockReturnValueOnce({ outcome: "ok", value: "used" });

  const fresh = runInFreshDirectory({ parent: parent.value, prefix: ".scratch-", use });
  const [call] = use.mock.calls;
  assert.isDefined(call);
  const [folder] = call;
  const place = path.relative({ from: parent.value, to: folder });
  const listed = directories.list({ path: parent.value });

  expect(fresh).toEqual({ outcome: "ok", value: "used" });
  expect(place).toEqual({
    relation: "within-root",
    path: expect.stringMatching(/^\.scratch-[^/\\]+$/),
  });
  expect(listed).toEqual({ outcome: "ok", value: [] });
});

it.each([
  {
    name: "succeeds",
    used: { outcome: "ok", value: "used" },
    expected: {
      outcome: "failed",
      error: {
        kind: "temporary-directory-failed",
        failure: {
          kind: "unremoved",
          path: expect.stringMatching(/hone-/u),
          detail: expect.stringMatching(/hone-/u),
        },
      },
    },
  },
  {
    name: "fails",
    used: { outcome: "failed", error: { kind: "tool-failed" } },
    expected: { outcome: "failed", error: { kind: "tool-failed" } },
  },
] as const)(
  "gives back the right failure when the directory cannot be removed after a use that $name",
  ({ used, expected }) => {
    const root = createDefaultPathPort({}).resolve({ path: import.meta.dirname });
    assert(root.outcome === "ok");
    const text = createDefaultFileTextPort({});
    const directories = createDefaultDirectoryTreePort();
    const files = createDefaultFileRemovalPort({});
    const use = vi
      .fn<(folder: AbsolutePath) => Result<"used", { readonly kind: "tool-failed" }>>()
      .mockImplementationOnce((folder) => {
        directories.remove({ path: folder });
        text.write({ path: folder, text: "" });
        onTestFinished(() => {
          files.remove({ path: folder });
        });
        return used;
      });

    const temporary = runInTemporaryDirectory({ outside: root.value, use });

    expect(temporary).toEqual(expected);
  },
);

it("gives back the failure to make a fresh directory under a parent that is not there, without using it", () => {
  const root = createDefaultPathPort({}).resolve({ path: import.meta.dirname });
  assert(root.outcome === "ok");
  const parent = absolutePathSchema.parse(`${root.value}/absent-parent`);
  const use = vi.fn<(folder: AbsolutePath) => Result<"used", { readonly kind: "tool-failed" }>>();

  const fresh = runInFreshDirectory({ parent, prefix: "x-", use });

  expect(fresh).toEqual({
    outcome: "failed",
    error: {
      kind: "temporary-directory-failed",
      failure: { kind: "parser-text", parser: "node", text: expect.stringMatching(/\bENOENT\b/u) },
    },
  });
  expect(use).not.toHaveBeenCalled();
});

it("gives back the refused temporary root without using a directory", () => {
  const path = createDefaultPathPort({});
  const root = path.resolve({ path: import.meta.dirname });
  assert(root.outcome === "ok");
  const allocated = createTemporaryDirectoryOutside({ outside: root.value });
  assert(allocated.outcome === "ok");
  onTestFinished(() => {
    createDefaultDirectoryTreePort().remove({ path: allocated.value });
  });
  const temporaryRoot = absolutePathSchema.parse(path.directoryOf({ path: allocated.value }));
  const use = vi.fn<(folder: AbsolutePath) => Result<"used", { readonly kind: "tool-failed" }>>();

  const temporary = runInTemporaryDirectory({ outside: temporaryRoot, use });

  expect(temporary).toEqual({
    outcome: "failed",
    error: {
      kind: "temporary-directory-failed",
      failure: { kind: "inside-repository" },
    },
  });
  expect(use).not.toHaveBeenCalled();
});
