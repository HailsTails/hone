import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../src/application/ports/file-system/file-text-port.ts";
import {
  createBuildFailure,
  createBuiltList,
  mapProblemsToBuilt,
  readBuildText,
} from "./build-result.ts";

describe("createBuildFailure", () => {
  it("names the step that failed, then its detail", () => {
    const failure = createBuildFailure({ label: "bundle", detail: "no entry" });

    expect(failure).toEqual({ outcome: "failed", error: "FAIL: bundle: no entry" });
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
      error: { kind: "unreadable", path: "/pkg/package.json", detail: "EACCES" },
    });

    const text = readBuildText({ read, path: "/pkg/package.json" });

    expect(text).toEqual({ outcome: "failed", error: "FAIL: read /pkg/package.json: EACCES" });
  });
});

describe("mapProblemsToBuilt", () => {
  it("passes when there is no problem", () => {
    const built = mapProblemsToBuilt({ label: "pins", problems: [] });

    expect(built).toEqual({ outcome: "ok", value: null });
  });

  it("fails naming every problem, in order", () => {
    const built = mapProblemsToBuilt({ label: "pins", problems: ["zod 4.4.2", "levn 0.4.0"] });

    expect(built).toEqual({ outcome: "failed", error: "FAIL: pins: zod 4.4.2; levn 0.4.0" });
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
        { outcome: "failed", error: "FAIL: first" },
        { outcome: "failed", error: "FAIL: second" },
      ],
    });

    expect(listed).toEqual({ outcome: "failed", error: "FAIL: first" });
  });
});
