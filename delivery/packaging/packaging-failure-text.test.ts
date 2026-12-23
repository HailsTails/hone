import { describe, expect, it } from "vitest";

import { mapLockFaultToText, mapPackageCommandFailureToText } from "./packaging-failure-text.ts";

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

describe("mapPackageCommandFailureToText on a failed build", () => {
  it.each([
    {
      failure: {
        kind: "file-step-failed",
        step: "read",
        path: "/p/a.json",
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
      word: /\/p\/a\.json: EACCES$/u,
    },
    {
      failure: {
        kind: "file-step-failed",
        step: "create-folder",
        path: "out/a.js",
        detail: { kind: "parser-text", parser: "node", text: "EEXIST" },
      },
      word: /\bout\/a\.js: EEXIST$/u,
    },
    {
      failure: {
        kind: "stage-uncreatable",
        detail: { kind: "parser-text", parser: "node", text: "ENOSPC" },
      },
      word: /\bENOSPC$/u,
    },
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
        failure: { kind: "source-missing", path: "rules/cases/x.md" },
      },
      word: /\brules\/cases\/x\.md\b/u,
    },
    {
      failure: {
        kind: "catalogue-pages-unrendered",
        failure: { kind: "entry-missing", listing: "principles", name: "one-place" },
      },
      word: /\bprinciples\b.*\bone-place$/u,
    },
    {
      failure: {
        kind: "catalogue-pages-unrendered",
        failure: { kind: "case-owes-nothing", case: "copied-rule" },
      },
      word: /\bcopied-rule\b/u,
    },
    {
      failure: {
        kind: "catalogue-pages-unrendered",
        failure: {
          kind: "item-file-refused",
          path: "rules/a/b.md",
          detail: { kind: "item", fault: { kind: "facts-file-missing", facts: "b.json" } },
        },
      },
      word: /\bfile-malformed rules\/a\/b\.md\b.*\bb\.json\b/u,
    },
    {
      failure: {
        kind: "catalogue-pages-unrendered",
        failure: { kind: "facts-in-page", path: "rules/a/c.md" },
      },
      word: /\brules\/a\/c\.md\b/u,
    },
    {
      failure: {
        kind: "catalogue-pages-unrendered",
        failure: {
          kind: "catalogue-unloaded",
          failure: {
            kind: "file-unreadable",
            path: "rules/a.json",
            detail: { kind: "parser-text", parser: "node", text: "gone" },
          },
        },
      },
      word: /\brules\/a\.json gone\b/u,
    },
  ] as const)("words $failure.kind with its data", ({ failure, word }) => {
    const text = mapPackageCommandFailureToText({ failure: { kind: "build-failed", failure } });

    expect(text).toMatch(word);
  });
});

describe("mapPackageCommandFailureToText on declarations the build could not make", () => {
  it.each([
    {
      failure: {
        kind: "emit-failed",
        failure: {
          kind: "typescript-unloaded",
          failures: [
            { kind: "tool-failed", detail: { kind: "unconverted", text: "x" } },
            {
              kind: "plugin-conflict",
              detail: { kind: "parser-text", parser: "eslint", text: "y" },
            },
          ],
        },
      },
      word: /\bemit declarations: load typescript: tool-failed\nload typescript: plugin-conflict$/u,
    },
    {
      failure: {
        kind: "emit-failed",
        failure: {
          kind: "project-config-unread",
          path: "tsconfig.json",
          message: { kind: "parser-text", parser: "typescript", text: "Cannot read file" },
        },
      },
      word: /\bemit declarations: read tsconfig\.json: Cannot read file$/u,
    },
    {
      failure: {
        kind: "publication-refused",
        problems: [
          {
            kind: "emit-diagnosed",
            diagnostic: {
              place: { kind: "file", path: "src/a.ts" },
              message: { kind: "parser-text", parser: "typescript", text: "Cannot find module" },
            },
          },
          {
            kind: "emit-diagnosed",
            diagnostic: {
              place: { kind: "program" },
              message: { kind: "parser-text", parser: "typescript", text: "Option is unknown" },
            },
          },
        ],
      },
      word: /\bpublish declarations: [^;]*\bsrc\/a\.ts: Cannot find module; [^;]*: Option is unknown$/u,
    },
    {
      failure: {
        kind: "publication-refused",
        problems: [
          { kind: "reached-unemitted", path: "src/b.d.ts" },
          { kind: "import-unshipped", path: "src/c.d.ts", specifier: "eslint" },
        ],
      },
      word: /\bsrc\/b\.d\.ts\b[^;]*; src\/c\.d\.ts\b[^;]*\beslint\b/u,
    },
  ] as const)("words $failure.kind with its data", ({ failure, word }) => {
    const text = mapPackageCommandFailureToText({
      failure: { kind: "build-failed", failure: { kind: "declarations-unbuilt", failure } },
    });

    expect(text).toMatch(word);
  });

  it.each([
    {
      refusal: { kind: "value-exported", name: "answer" },
      word: /\bsrc\/entry\.d\.ts: [^;]*\banswer\b/u,
    },
    {
      refusal: { kind: "value-re-exported", from: { kind: "specifier", specifier: "./other.js" } },
      word: /\bsrc\/entry\.d\.ts: [^;]*\.\/other\.js\b/u,
    },
    {
      refusal: { kind: "value-imported", from: { kind: "specifier", specifier: "zod" } },
      word: /\bsrc\/entry\.d\.ts: [^;]*\bzod\b/u,
    },
    {
      refusal: { kind: "module-declared", name: "Space" },
      word: /\bsrc\/entry\.d\.ts: [^;]*\bSpace\b/u,
    },
    {
      refusal: { kind: "import-equals", name: "Alias" },
      word: /\bsrc\/entry\.d\.ts: [^;]*\bAlias\b/u,
    },
    {
      refusal: { kind: "namespace-exported", name: "Hone" },
      word: /\bsrc\/entry\.d\.ts: [^;]*\bHone\b/u,
    },
    {
      refusal: { kind: "statement-unpublishable", syntaxKind: 263 },
      word: /\bsrc\/entry\.d\.ts: [^;]*\b263\b/u,
    },
    {
      refusal: { kind: "dropped-value-queried", name: "settings" },
      word: /\bsrc\/entry\.d\.ts: [^;]*\bsettings\b/u,
    },
  ] as const)("words a refused $refusal.kind with its data and its file", ({ refusal, word }) => {
    const text = mapPackageCommandFailureToText({
      failure: {
        kind: "build-failed",
        failure: {
          kind: "declarations-unbuilt",
          failure: {
            kind: "publication-refused",
            problems: [{ kind: "statement-refused", path: "src/entry.d.ts", refusal }],
          },
        },
      },
    });

    expect(text).toMatch(word);
  });
});

describe("mapPackageCommandFailureToText", () => {
  it.each([
    {
      failure: {
        kind: "pack-destination-uncreatable",
        path: "/work/tarball",
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
      word: /\/work\/tarball\b.*\bEACCES$/u,
    },
    {
      failure: {
        kind: "npm-pack-failed",
        outputRoot: "/work/build",
        run: { outcome: "exited", exitCode: 1, output: "npm ERR! pack" },
      },
      word: /\/work\/build\b.*"exitCode":1\b.*npm ERR! pack/u,
    },
    {
      failure: { kind: "tarballs-not-one", destination: "/work/tarball", count: 2 },
      word: /\b2\b.*\/work\/tarball\b/u,
    },
    {
      failure: { kind: "builds-differ", files: ["src/a.js", "src/b.js"] },
      word: /\bsrc\/a\.js, src\/b\.js$/u,
    },
    {
      failure: {
        kind: "built-file-unread",
        failure: {
          kind: "unreadable",
          path: "/second/src/hone.js",
          detail: { kind: "parser-text", parser: "node", text: "EACCES" },
        },
      },
      word: /\/second\/src\/hone\.js\b.*\bEACCES$/u,
    },
    {
      failure: {
        kind: "tarball-digest-unread",
        path: "/first.tgz",
        detail: { kind: "parser-text", parser: "node", text: "ENOENT" },
      },
      word: /\/first\.tgz\b.*\bENOENT$/u,
    },
    { failure: { kind: "package-root-unlocated", detail: "ENOENT" }, word: /\bENOENT$/u },
    {
      failure: {
        kind: "artefacts-uncleared",
        path: "/artefacts",
        detail: { kind: "path-not-absolute", path: "artefacts" },
      },
      word: /\/artefacts\b.* artefacts\b/u,
    },
    {
      failure: {
        kind: "artefacts-uncleared",
        path: "/artefacts",
        detail: { kind: "parser-text", parser: "node", text: "EBUSY" },
      },
      word: /\/artefacts\b.*\bEBUSY$/u,
    },
    {
      failure: {
        kind: "temporary-root-uncreatable",
        detail: { kind: "parser-text", parser: "node", text: "ENOSPC" },
      },
      word: /\bENOSPC$/u,
    },
    {
      failure: {
        kind: "temporary-root-unremovable",
        path: "/tmp/d",
        detail: { kind: "parser-text", parser: "node", text: "EPERM" },
      },
      word: /\/tmp\/d\b.*\bEPERM$/u,
    },
  ] as const)("words $failure.kind with its data", ({ failure, word }) => {
    const text = mapPackageCommandFailureToText({ failure });

    expect(text).toMatch(word);
  });
});
