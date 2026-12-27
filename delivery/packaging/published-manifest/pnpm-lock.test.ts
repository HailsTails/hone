import { describe, expect, it } from "vitest";

import { readLockedDependencies } from "./pnpm-lock.ts";

const lockOf = (request: {
  readonly header: string;
  readonly importers: string;
}): string => `${request.header}
${request.importers}
snapshots:

  zod@4.4.3: {}
`;

const HEADER = "lockfileVersion: '9.0'";

const IMPORTERS = `importers:

  .:
    dependencies:
      '@eslint/plugin-kit':
        specifier: 0.7.3
        version: 0.7.3
      zod:
        specifier: 4.4.3
        version: 4.4.3
    devDependencies:
      vitest:
        specifier: 4.1.11
        version: 4.1.11(@types/node@25.9.1)
`;

const LOCK = lockOf({ header: HEADER, importers: IMPORTERS });

const importersHoldingZodAt = (request: { readonly version: string }): string => `importers:

  .:
    dependencies:
      zod:
        specifier: ${request.version}
        version: ${request.version}
`;

const lockHoldingZodAt = (request: { readonly version: string }): string =>
  lockOf({ header: HEADER, importers: importersHoldingZodAt(request) });

const DEPENDENCIES = ["zod", "@eslint/plugin-kit"];

describe("readLockedDependencies", () => {
  it("reads the version the lock holds for each of the package's dependencies, development tools left out", () => {
    const lockedDependencies = readLockedDependencies({
      lockText: LOCK,
      dependencies: DEPENDENCIES,
    });

    expect(lockedDependencies).toEqual({
      outcome: "ok",
      value: [
        { name: "zod", version: "4.4.3" },
        { name: "@eslint/plugin-kit", version: "0.7.3" },
      ],
    });
  });

  it("reads a version without the peer suffix the lock adds to it", () => {
    const lockedDependencies = readLockedDependencies({
      lockText: lockHoldingZodAt({ version: "4.4.3(typescript@6.0.3)" }),
      dependencies: ["zod"],
    });

    expect(lockedDependencies).toEqual({
      outcome: "ok",
      value: [{ name: "zod", version: "4.4.3" }],
    });
  });
});

describe("readLockedDependencies on a lock it does not read", () => {
  it("fails naming a dependency of the package the lock does not hold", () => {
    const lockedDependencies = readLockedDependencies({
      lockText: LOCK,
      dependencies: ["zod", "esbuild"],
    });

    expect(lockedDependencies).toEqual({
      outcome: "failed",
      error: { kind: "dependency-unlocked", name: "esbuild" },
    });
  });

  it("fails naming a lockfileVersion other than the one it reads", () => {
    const lockedDependencies = readLockedDependencies({
      lockText: lockOf({ header: "lockfileVersion: '8.0'", importers: IMPORTERS }),
      dependencies: DEPENDENCIES,
    });

    expect(lockedDependencies).toEqual({
      outcome: "failed",
      error: { kind: "lockfile-version-unsupported", found: "8.0" },
    });
  });

  it("fails naming a lock that gives no lockfileVersion", () => {
    const lockedDependencies = readLockedDependencies({
      lockText: lockOf({ header: "", importers: IMPORTERS }),
      dependencies: DEPENDENCIES,
    });

    expect(lockedDependencies).toEqual({
      outcome: "failed",
      error: { kind: "lockfile-version-missing" },
    });
  });

  it("fails naming a section the lock lacks", () => {
    const withoutImporters = readLockedDependencies({
      lockText: lockOf({ header: HEADER, importers: "" }),
      dependencies: DEPENDENCIES,
    });
    const withoutRootImporter = readLockedDependencies({
      lockText: lockOf({
        header: HEADER,
        importers: "importers:\n\n  other:\n    dependencies: {}\n",
      }),
      dependencies: DEPENDENCIES,
    });

    expect([withoutImporters, withoutRootImporter]).toEqual([
      { outcome: "failed", error: { kind: "importers-missing" } },
      { outcome: "failed", error: { kind: "root-importer-missing" } },
    ]);
  });

  it("fails naming a double-quoted key it does not read", () => {
    const lockedDependencies = readLockedDependencies({
      lockText: lockOf({
        header: HEADER,
        importers: `importers:

  .:
    dependencies:
      "@eslint/plugin-kit":
        specifier: 0.7.3
        version: 0.7.3
`,
      }),
      dependencies: DEPENDENCIES,
    });

    expect(lockedDependencies).toEqual({
      outcome: "failed",
      error: { kind: "double-quoted-key", line: '"@eslint/plugin-kit":' },
    });
  });

  it.each([
    { version: "link:../zod", problem: "link" },
    { version: "file:../zod", problem: "file" },
    { version: "workspace:*", problem: "workspace" },
    { version: "npm:zod@4.4.3", problem: "alias" },
    { version: "other@4.4.3", problem: "alias" },
    { version: "latest", problem: "not-semver" },
    { version: "{a: 1}", problem: "flow" },
  ] as const)("fails naming the root importer's $version value for zod", ({ version, problem }) => {
    const lockText = lockHoldingZodAt({ version });

    const lockedDependencies = readLockedDependencies({ lockText, dependencies: ["zod"] });

    expect(lockedDependencies).toEqual({
      outcome: "failed",
      error: { kind: "version-unreadable", name: "zod", value: version, problem },
    });
  });

  it("fails naming a dependency the root importer holds with no version", () => {
    const lockedDependencies = readLockedDependencies({
      lockText: lockOf({
        header: HEADER,
        importers: "importers:\n\n  .:\n    dependencies:\n      zod:\n        specifier: 4.4.3\n",
      }),
      dependencies: ["zod"],
    });

    expect(lockedDependencies).toEqual({
      outcome: "failed",
      error: { kind: "version-unreadable", name: "zod", value: "", problem: "empty" },
    });
  });
});
