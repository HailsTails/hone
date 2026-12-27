import { describe, expect, it } from "vitest";

import { mapBuildFailureToText, mapLockFaultToText } from "./packaging-failure-text.ts";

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

describe("mapBuildFailureToText", () => {
  it.each([
    {
      failure: { kind: "file-step-failed", step: "read", path: "/p/a.json", detail: "EACCES" },
      word: /\/p\/a\.json: EACCES$/u,
    },
    {
      failure: {
        kind: "file-step-failed",
        step: "create-folder",
        path: "out/a.js",
        detail: "EEXIST",
      },
      word: /\bout\/a\.js: EEXIST$/u,
    },
    { failure: { kind: "stage-uncreatable", detail: "ENOSPC" }, word: /\bENOSPC$/u },
    {
      failure: { kind: "bundle-failed", detail: "Could not resolve x" },
      word: /\bCould not resolve x$/u,
    },
    { failure: { kind: "package-root-unresolved", path: "rel/pkg" }, word: /\brel\/pkg$/u },
    {
      failure: {
        kind: "lock-unreadable",
        path: "/p/pnpm-lock.yaml",
        fault: { kind: "dependency-unlocked", name: "esbuild" },
      },
      word: /\/p\/pnpm-lock\.yaml:.*\besbuild\b/u,
    },
    {
      failure: {
        kind: "manifest-invalid",
        manifest: "development",
        failure: {
          kind: "manifest-invalid",
          detail: "Unexpected end",
        },
      },
      word: /\bUnexpected end$/u,
    },
    {
      failure: {
        kind: "piece-invalid",
        path: "engines/a/piece.json",
        detail: { kind: "parser-text", parser: "zod", text: "bad module" },
      },
      word: /\bengines\/a\/piece\.json: bad module$/u,
    },
    {
      failure: {
        kind: "pins-unlocked",
        lock: "pnpm-lock.yaml",
        problems: [
          { kind: "pin-unheld", name: "zod", pin: "4.4.3" },
          { kind: "pin-not-locked", name: "levn", pin: "1.0.0", locked: "0.4.1" },
        ],
      },
      word: /\bpnpm-lock\.yaml\b.*\bzod\b.*\b4\.4\.3\b.*; levn\b.*\b1\.0\.0\b.*\b0\.4\.1$/u,
    },
    {
      failure: { kind: "links-dead", links: [{ page: "README.md", target: "docs/x.md" }] },
      word: /\bREADME\.md\b.*\bdocs\/x\.md$/u,
    },
    {
      failure: { kind: "versions-named", mentions: [{ file: "README.md", mention: "3.1.0" }] },
      word: /\bREADME\.md\b.*\b3\.1\.0$/u,
    },
    {
      failure: {
        kind: "imports-undeclared",
        imports: [{ output: "src/hone.js", specifier: "levn" }],
      },
      word: /\bsrc\/hone\.js\b.*\blevn$/u,
    },
    {
      failure: { kind: "package-code-bundled", roots: ["node_modules/zod"] },
      word: /\bnode_modules\/zod\b/u,
    },
    {
      failure: {
        kind: "entries-misplaced",
        entries: [{ entryPoint: "src/hone.ts", built: "src/hone.js" }],
      },
      word: /\bsrc\/hone\.ts\b.*\bsrc\/hone\.js$/u,
    },
    {
      failure: {
        kind: "catalogue-pages-unrendered",
        detail: { kind: "unconverted", text: "no page" },
      },
      word: /\bno page$/u,
    },
    {
      failure: {
        kind: "declarations-unbuilt",
        detail: { kind: "unconverted", text: "emit declarations: x" },
      },
      word: /\bemit declarations: x$/u,
    },
  ] as const)("words $failure.kind with its data", ({ failure, word }) => {
    const text = mapBuildFailureToText({ failure });

    expect(text).toMatch(word);
  });
});
