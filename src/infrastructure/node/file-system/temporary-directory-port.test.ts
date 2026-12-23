import { assert, expect, it, onTestFinished, vi } from "vitest";

import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import { absolutePathSchema } from "../../content-files/absolute-path.ts";
import { createDefaultPathPort } from "../path-port.ts";
import { createDefaultDirectoryTreePort } from "./directory-tree-port.ts";
import { createDefaultFileTextPort } from "./file-system-port.ts";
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
    error: { kind: "parser-text", parser: "node", text: expect.stringMatching(/\bENOENT\b/u) },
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
    error: { kind: "inside-repository" },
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

it("still removes the temporary directory when its use throws, and lets the throw through", async () => {
  const root = createDefaultPathPort({}).resolve({ path: import.meta.dirname });
  assert(root.outcome === "ok");
  const text = createDefaultFileTextPort({});
  const use = vi
    .fn<(folder: AbsolutePath) => Result<"used", { readonly kind: "tool-failed" }>>()
    .mockImplementationOnce(JSON.parse);

  const thrown: unknown = await Promise.resolve()
    .then(() => runInTemporaryDirectory({ outside: root.value, use }))
    .then(
      () => "returned",
      (error: unknown) => error,
    );
  const [[folder]] = use.mock.calls;
  const existence = text.exists({ path: folder });

  expect(thrown).toBeInstanceOf(SyntaxError);
  expect(existence).toBe("absent");
});

it("runs its use in a fresh directory under the parent it is given, then removes it", () => {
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
  const [[folder]] = use.mock.calls;
  const place = path.relative({ from: parent.value, to: folder });
  const listed = directories.list({ path: parent.value });

  expect(fresh).toEqual({ outcome: "ok", value: "used" });
  expect(place).toEqual({
    relation: "within-root",
    path: expect.stringMatching(/^\.scratch-[^/\\]+$/),
  });
  expect(listed).toEqual({ outcome: "ok", value: [] });
});

it("says why no fresh directory could be created, and runs nothing", () => {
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
