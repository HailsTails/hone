import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import { readVersionOneJson, readVersionOneJsonText } from "./version-one-json.ts";

describe("readVersionOneJsonText", () => {
  it("hands on the text it read beside the document it parsed", () => {
    const fileText = {
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValue({ outcome: "ok", value: '{\r\n\t"version": 1\r\n}' }),
      exists: vi.fn<FileTextPort["exists"]>(),
    };

    const read = readVersionOneJsonText({ fileText, path: "/disciplines.json" });

    expect(read).toEqual({
      outcome: "ok",
      value: { text: '{\r\n\t"version": 1\r\n}', document: { version: 1 } },
    });
  });

  it("refuses a document of another version, as readVersionOneJson does", () => {
    const fileText = {
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValue({ outcome: "ok", value: '{ "version": 2 }' }),
      exists: vi.fn<FileTextPort["exists"]>(),
    };

    const read = readVersionOneJsonText({ fileText, path: "/disciplines.json" });

    expect(read).toEqual({
      outcome: "failed",
      error: { kind: "unsupported-version", path: "/disciplines.json", found: 2 },
    });
  });
});

describe("readVersionOneJson", () => {
  it("reads the JSON document at the path, asking for that path", () => {
    const read = vi
      .fn<FileTextPort["read"]>()
      .mockReturnValue({ outcome: "ok", value: '{ "version": 1, "id": "CD-14" }' });
    const fileText = { read, exists: vi.fn<FileTextPort["exists"]>() };

    const document = readVersionOneJson({ fileText, path: "/rules/CD-14/discipline.json" });

    expect({ document, asked: read.mock.calls }).toEqual({
      document: { outcome: "ok", value: { version: 1, id: "CD-14" } },
      asked: [[{ path: "/rules/CD-14/discipline.json" }]],
    });
  });

  it("reads a document that names no version", () => {
    const fileText = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: "[1, 2]" }),
      exists: vi.fn<FileTextPort["exists"]>(),
    };

    const document = readVersionOneJson({ fileText, path: "/names.json" });

    expect(document).toEqual({ outcome: "ok", value: [1, 2] });
  });

  it("is file-unreadable with the path and the reason when the file cannot be read", () => {
    const fileText = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({
        outcome: "failed",
        error: { kind: "unreadable", path: "/piece.json", detail: "ENOENT" },
      }),
      exists: vi.fn<FileTextPort["exists"]>(),
    };

    const document = readVersionOneJson({ fileText, path: "/piece.json" });

    expect(document).toEqual({
      outcome: "failed",
      error: { kind: "file-unreadable", path: "/piece.json", detail: "ENOENT" },
    });
  });

  it("is file-malformed with the path when the text is not JSON", () => {
    const fileText = {
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: "{" }),
      exists: vi.fn<FileTextPort["exists"]>(),
    };

    const document = readVersionOneJson({ fileText, path: "/piece.json" });

    expect(document).toEqual({
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: "/piece.json",
        detail: { kind: "parser-text", parser: "json", text: expect.any(String) },
      },
    });
  });

  it("is unsupported-version with the version it found for a version other than 1", () => {
    const fileText = {
      read: vi
        .fn<FileTextPort["read"]>()
        .mockReturnValue({ outcome: "ok", value: '{ "version": 2 }' }),
      exists: vi.fn<FileTextPort["exists"]>(),
    };

    const document = readVersionOneJson({ fileText, path: "/piece.json" });

    expect(document).toEqual({
      outcome: "failed",
      error: { kind: "unsupported-version", path: "/piece.json", found: 2 },
    });
  });
});
