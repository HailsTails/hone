import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import { createBuiltList, createFileStepFailure, readBuildText } from "./build-result.ts";

describe("createFileStepFailure", () => {
  it("fails naming the step, the path and the detail", () => {
    const failure = createFileStepFailure({
      step: "write",
      path: "/out/x.js",
      detail: { kind: "parser-text", parser: "node", text: "ENOSPC" },
    });

    expect(failure).toEqual({
      outcome: "failed",
      error: {
        kind: "file-step-failed",
        step: "write",
        path: "/out/x.js",
        detail: { kind: "parser-text", parser: "node", text: "ENOSPC" },
      },
    });
  });
});

describe("readBuildText", () => {
  it("gives back the text the port reads", () => {
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: "{}" });

    const text = readBuildText({ read, path: "/pkg/package.json" });

    expect({ text, calls: read.mock.calls }).toEqual({
      text: { outcome: "ok", value: "{}" },
      calls: [[{ path: "/pkg/package.json" }]],
    });
  });

  it("fails naming the path it could not read, with the port's detail", () => {
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "unreadable",
        path: "/pkg/package.json",
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
    });

    const text = readBuildText({ read, path: "/pkg/package.json" });

    expect(text).toEqual({
      outcome: "failed",
      error: {
        kind: "file-step-failed",
        step: "read",
        path: "/pkg/package.json",
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
    });
  });
});

describe("createBuiltList", () => {
  it("lists every value when each result is ok", () => {
    const listed = createBuiltList({
      results: [
        { outcome: "ok", value: "a" },
        { outcome: "ok", value: "b" },
      ],
    });

    expect(listed).toEqual({ outcome: "ok", value: ["a", "b"] });
  });

  it("gives back the first failure", () => {
    const listed = createBuiltList({
      results: [
        { outcome: "ok", value: "a" },
        { outcome: "failed", error: { kind: "bundle-failed", detail: "first" } },
        { outcome: "failed", error: { kind: "bundle-failed", detail: "second" } },
      ],
    });

    expect(listed).toEqual({
      outcome: "failed",
      error: { kind: "bundle-failed", detail: "first" },
    });
  });
});
