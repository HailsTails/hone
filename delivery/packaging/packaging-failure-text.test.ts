import { describe, expect, it } from "vitest";

import { mapLockFaultToText } from "./packaging-failure-text.ts";

describe("mapLockFaultToText", () => {
  it.each([
    { failure: { kind: "double-quoted-key", line: '"@x/y":' }, word: /"@x\/y":/u },
    {
      failure: { kind: "lockfile-version-unsupported", found: "8.0" },
      word: /\b8\.0\b.*\b9\.0\b/u,
    },
    { failure: { kind: "lockfile-version-missing" }, word: /\b9\.0\b/u },
    { failure: { kind: "dependency-unlocked", name: "esbuild" }, word: /\besbuild\b/u },
    {
      failure: { kind: "version-unreadable", name: "zod", value: "link:../zod", problem: "link" },
      word: /\bzod: link:\.\.\/zod$/u,
    },
    {
      failure: { kind: "version-unreadable", name: "zod", value: "", problem: "empty" },
      word: /\bzod$/u,
    },
  ] as const)("words $failure.kind with its data", ({ failure, word }) => {
    const text = mapLockFaultToText({ failure });

    expect(text).toMatch(word);
  });

  it.each([{ kind: "importers-missing" }, { kind: "root-importer-missing" }] as const)(
    "words $kind",
    (failure) => {
      const text = mapLockFaultToText({ failure });

      expect(text).not.toBe("");
    },
  );
});
