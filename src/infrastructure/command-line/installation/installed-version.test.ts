import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import { createPathPort } from "../../node/path-port.ts";
import { installedVersionOf } from "./installed-version.ts";

const PACKAGE_PATH = "/install/package.json";

const PATH = createPathPort({ flavour: "posix", workingDirectory: () => "/work" });

const MODULE_URL = "file:///install/src/hone.ts";

const createFileText = (request: { readonly read: FileTextPort["read"] }): FileTextPort => ({
  read: request.read,
  exists: vi.fn<FileTextPort["exists"]>(),
  write: vi.fn<FileTextPort["write"]>(),
});

describe("installedVersionOf", () => {
  it("reads the version from the package.json of the install the command runs from", () => {
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "ok",
      value: '{"name":"@hailstails/hone","version":"1.0.0"}',
    });

    const version = installedVersionOf({
      fileText: createFileText({ read }),
      path: PATH,
      moduleUrl: MODULE_URL,
    });

    expect(version).toEqual({ outcome: "ok", value: "1.0.0" });
    expect(read).toHaveBeenCalledExactlyOnceWith({ path: PACKAGE_PATH });
  });

  it("is file-unreadable when the install's package.json cannot be read", () => {
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "unreadable", path: PACKAGE_PATH, detail: "EACCES" },
    });

    const version = installedVersionOf({
      fileText: createFileText({ read }),
      path: PATH,
      moduleUrl: MODULE_URL,
    });

    expect(version).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", path: PACKAGE_PATH, detail: "EACCES" },
    });
  });

  it("is file-malformed in the parser's words when the install's package.json is not JSON", () => {
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: "{" });

    const version = installedVersionOf({
      fileText: createFileText({ read }),
      path: PATH,
      moduleUrl: MODULE_URL,
    });

    expect(version).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: PACKAGE_PATH,
        detail: { kind: "parser-text", parser: "json", text: expect.any(String) },
      },
    });
  });

  it("is file-malformed when the install's package.json holds no version", () => {
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValue({ outcome: "ok", value: '{"name":"@hailstails/hone"}' });

    const version = installedVersionOf({
      fileText: createFileText({ read }),
      path: PATH,
      moduleUrl: MODULE_URL,
    });

    expect(version).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: PACKAGE_PATH,
        detail: {
          kind: "fields-refused",
          fields: [{ kind: "field-refused", path: ["version"], refusal: { kind: "missing" } }],
        },
      },
    });
  });
});

describe("installedVersionOf with a version of the wrong type", () => {
  it("is file-malformed naming the version as a field that must be text", () => {
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValue({ outcome: "ok", value: '{"name":"@hailstails/hone","version":3}' });

    const version = installedVersionOf({
      fileText: createFileText({ read }),
      path: PATH,
      moduleUrl: MODULE_URL,
    });

    expect(version).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: PACKAGE_PATH,
        detail: {
          kind: "fields-refused",
          fields: [
            {
              kind: "field-refused",
              path: ["version"],
              refusal: { kind: "wrong-type", type: "string" },
            },
          ],
        },
      },
    });
  });
});

describe("installedVersionOf on Windows", () => {
  it("names the install's package.json with forward slashes when it cannot be read", () => {
    const read = vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "unreadable", path: "C:/hone/package.json", detail: "ENOENT" },
    });

    const version = installedVersionOf({
      fileText: createFileText({ read }),
      path: createPathPort({ flavour: "windows", workingDirectory: () => "C:/work" }),
      moduleUrl: "file:///C:/hone/src/hone.ts",
    });

    expect(version).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", path: "C:/hone/package.json", detail: "ENOENT" },
    });
  });
});
