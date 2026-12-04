import { describe, expect, it, vi } from "vitest";

import type { CataloguePagesPort } from "./catalogue-pages-port.ts";
import type { DeclarationFilesPort } from "./declaration-files-port.ts";
import { buildPackage } from "./package-build.ts";
import type { PackageSourcePort } from "./package-source-port.ts";
import type { PackageWriterPort } from "./package-writer-port.ts";
import type { StagedBundlePort } from "./staged-bundle-port.ts";

describe("buildPackage", () => {
  it("writes the published manifest, the bundle, the copied files, the pages and the declarations to the output root", async () => {
    const write = vi
      .fn<PackageWriterPort["write"]>()
      .mockReturnValue({ outcome: "ok", value: { outputRoot: "/out", files: ["package.json"] } });

    const built = await buildPackage({
      doers: {
        source: {
          read: vi.fn<PackageSourcePort["read"]>().mockReturnValue({
            outcome: "ok",
            value: {
              plan: {
                entryPoints: [],
                command: "src/hone.js",
                copied: ["README.md"],
                pieces: [],
                exported: [],
              },
              developmentManifest:
                '{ "version": "0.0.0", "private": true, "type": "module", "description": "Runs disciplines.", "keywords": ["disciplines"], "license": "MIT-0", "author": "Example Author", "engines": { "node": ">=22.18.0" }, "dependencies": {}, "peerDependencies": {}, "peerDependenciesMeta": {} }',
              lock: {
                path: "/package/pnpm-lock.yaml",
                text: "lockfileVersion: '9.0'\nimporters:\n  .: {}\n",
              },
              copied: [{ path: "README.md", text: "# Hone\n" }],
            },
          }),
        },
        bundler: {
          bundle: vi
            .fn<StagedBundlePort["bundle"]>()
            .mockResolvedValue({ outcome: "ok", value: { outputs: [], packageRoots: [] } }),
        },
        pages: {
          render: vi.fn<CataloguePagesPort["render"]>().mockReturnValue({
            outcome: "ok",
            value: [{ path: "rules/rules.md", text: "# Rules\n" }],
          }),
        },
        declarations: {
          emit: vi.fn<DeclarationFilesPort["emit"]>().mockResolvedValue({
            outcome: "ok",
            value: [{ path: "src/testing.d.ts", text: "export {};\n" }],
          }),
        },
        writer: { write },
      },
      publicEntries: [{ subpath: "testing", source: "src/testing.ts" }],
      packageRoot: "/package",
      outputRoot: "/out",
    });

    expect({ built, written: write.mock.calls }).toEqual({
      built: { outcome: "ok", value: { outputRoot: "/out", files: ["package.json"] } },
      written: [
        [
          {
            outputRoot: "/out",
            files: [
              {
                path: "package.json",
                text: '{\n  "name": "@hailstails/hone",\n  "version": "0.0.0",\n  "description": "Checks a repository against the disciplines it selects, applies its recorded exceptions and prints one verdict.",\n  "keywords": [\n    "disciplines"\n  ],\n  "license": "MIT-0",\n  "author": "Example Author",\n  "repository": {\n    "type": "git",\n    "url": "git+https://github.com/HailsTails/hone.git"\n  },\n  "homepage": "https://github.com/HailsTails/hone#readme",\n  "bugs": {\n    "url": "https://github.com/HailsTails/hone/issues"\n  },\n  "publishConfig": {\n    "access": "public"\n  },\n  "type": "module",\n  "bin": {\n    "hone": "src/hone.js"\n  },\n  "exports": {\n    "./package.json": "./package.json",\n    "./testing": {\n      "types": "./src/testing.d.ts",\n      "default": "./src/testing.js"\n    }\n  },\n  "files": [\n    "README.md",\n    "rules",\n    "src"\n  ],\n  "engines": {\n    "node": "^22.18.0 || >=24"\n  },\n  "dependencies": {},\n  "peerDependencies": {},\n  "peerDependenciesMeta": {}\n}\n',
              },
              { path: "README.md", text: "# Hone\n" },
              { path: "rules/rules.md", text: "# Rules\n" },
              { path: "src/testing.d.ts", text: "export {};\n" },
            ],
          },
        ],
      ],
    });
  });

  it("bundles the plan's entries with each peer and each dependency external", async () => {
    const bundle = vi
      .fn<StagedBundlePort["bundle"]>()
      .mockResolvedValue({ outcome: "failed", error: "FAIL: stopped" });

    const built = await buildPackage({
      doers: {
        source: {
          read: vi.fn<PackageSourcePort["read"]>().mockReturnValue({
            outcome: "ok",
            value: {
              plan: {
                entryPoints: ["src/hone.ts"],
                command: "src/hone.js",
                copied: [],
                pieces: [],
                exported: [],
              },
              developmentManifest:
                '{ "version": "0.0.0", "private": true, "type": "module", "description": "Runs disciplines.", "keywords": ["disciplines"], "license": "MIT-0", "author": "Example Author", "engines": { "node": ">=22.18.0" }, "dependencies": { "zod": "^4.4.3" }, "peerDependencies": { "eslint": "^10.0.0" }, "peerDependenciesMeta": {} }',
              lock: {
                path: "/package/pnpm-lock.yaml",
                text: "lockfileVersion: '9.0'\nimporters:\n  .:\n    dependencies:\n      zod:\n        specifier: ^4.4.3\n        version: 4.4.3\nsnapshots:\n  zod@4.4.3: {}\n",
              },
              copied: [],
            },
          }),
        },
        bundler: { bundle },
        pages: { render: vi.fn<CataloguePagesPort["render"]>() },
        declarations: { emit: vi.fn<DeclarationFilesPort["emit"]>() },
        writer: { write: vi.fn<PackageWriterPort["write"]>() },
      },
      publicEntries: [],
      packageRoot: "/package",
      outputRoot: "/out",
    });

    expect({ built, bundled: bundle.mock.calls }).toEqual({
      built: { outcome: "failed", error: "FAIL: stopped" },
      bundled: [
        [
          {
            packageRoot: "/package",
            entryPoints: ["src/hone.ts"],
            external: ["eslint", "eslint/*", "zod", "zod/*"],
          },
        ],
      ],
    });
  });

  it("renders the catalogue pages from the copied files", async () => {
    const render = vi
      .fn<CataloguePagesPort["render"]>()
      .mockReturnValue({ outcome: "failed", error: "FAIL: stopped" });

    const built = await buildPackage({
      doers: {
        source: {
          read: vi.fn<PackageSourcePort["read"]>().mockReturnValue({
            outcome: "ok",
            value: {
              plan: {
                entryPoints: [],
                command: "src/hone.js",
                copied: ["README.md"],
                pieces: [],
                exported: [],
              },
              developmentManifest:
                '{ "version": "0.0.0", "private": true, "type": "module", "description": "Runs disciplines.", "keywords": ["disciplines"], "license": "MIT-0", "author": "Example Author", "engines": { "node": ">=22.18.0" }, "dependencies": {}, "peerDependencies": {}, "peerDependenciesMeta": {} }',
              lock: {
                path: "/package/pnpm-lock.yaml",
                text: "lockfileVersion: '9.0'\nimporters:\n  .: {}\n",
              },
              copied: [{ path: "README.md", text: "# Hone\n" }],
            },
          }),
        },
        bundler: {
          bundle: vi
            .fn<StagedBundlePort["bundle"]>()
            .mockResolvedValue({ outcome: "ok", value: { outputs: [], packageRoots: [] } }),
        },
        pages: { render },
        declarations: { emit: vi.fn<DeclarationFilesPort["emit"]>() },
        writer: { write: vi.fn<PackageWriterPort["write"]>() },
      },
      publicEntries: [],
      packageRoot: "/package",
      outputRoot: "/out",
    });

    expect({ built, rendered: render.mock.calls }).toEqual({
      built: { outcome: "failed", error: "FAIL: stopped" },
      rendered: [[{ packageRoot: "/package", copied: [{ path: "README.md", text: "# Hone\n" }] }]],
    });
  });

  it("emits the declarations of the public entries for the required peers", async () => {
    const emit = vi
      .fn<DeclarationFilesPort["emit"]>()
      .mockResolvedValue({ outcome: "failed", error: "FAIL: stopped" });

    const built = await buildPackage({
      doers: {
        source: {
          read: vi.fn<PackageSourcePort["read"]>().mockReturnValue({
            outcome: "ok",
            value: {
              plan: {
                entryPoints: [],
                command: "src/hone.js",
                copied: [],
                pieces: [],
                exported: [],
              },
              developmentManifest:
                '{ "version": "0.0.0", "private": true, "type": "module", "description": "Runs disciplines.", "keywords": ["disciplines"], "license": "MIT-0", "author": "Example Author", "engines": { "node": ">=22.18.0" }, "dependencies": {}, "peerDependencies": { "eslint": "^10.0.0" }, "peerDependenciesMeta": {} }',
              lock: {
                path: "/package/pnpm-lock.yaml",
                text: "lockfileVersion: '9.0'\nimporters:\n  .: {}\n",
              },
              copied: [],
            },
          }),
        },
        bundler: {
          bundle: vi
            .fn<StagedBundlePort["bundle"]>()
            .mockResolvedValue({ outcome: "ok", value: { outputs: [], packageRoots: [] } }),
        },
        pages: {
          render: vi
            .fn<CataloguePagesPort["render"]>()
            .mockReturnValue({ outcome: "ok", value: [] }),
        },
        declarations: { emit },
        writer: { write: vi.fn<PackageWriterPort["write"]>() },
      },
      publicEntries: [{ subpath: "testing", source: "src/testing.ts" }],
      packageRoot: "/package",
      outputRoot: "/out",
    });

    expect({ built, emitted: emit.mock.calls }).toEqual({
      built: { outcome: "failed", error: "FAIL: stopped" },
      emitted: [
        [
          {
            packageRoot: "/package",
            entries: [{ subpath: "testing", source: "src/testing.ts" }],
            requiredPeers: ["eslint"],
          },
        ],
      ],
    });
  });

  it("fails with the source's failure, writing nothing", async () => {
    const write = vi.fn<PackageWriterPort["write"]>();

    const built = await buildPackage({
      doers: {
        source: {
          read: vi
            .fn<PackageSourcePort["read"]>()
            .mockReturnValue({ outcome: "failed", error: "FAIL: list src: unreadable" }),
        },
        bundler: { bundle: vi.fn<StagedBundlePort["bundle"]>() },
        pages: { render: vi.fn<CataloguePagesPort["render"]>() },
        declarations: { emit: vi.fn<DeclarationFilesPort["emit"]>() },
        writer: { write },
      },
      publicEntries: [],
      packageRoot: "/package",
      outputRoot: "/out",
    });

    expect({ built, written: write.mock.calls }).toEqual({
      built: { outcome: "failed", error: "FAIL: list src: unreadable" },
      written: [],
    });
  });

  it("fails naming the development manifest it cannot read, writing nothing", async () => {
    const write = vi.fn<PackageWriterPort["write"]>();

    const built = await buildPackage({
      doers: {
        source: {
          read: vi.fn<PackageSourcePort["read"]>().mockReturnValue({
            outcome: "ok",
            value: {
              plan: {
                entryPoints: [],
                command: "src/hone.js",
                copied: [],
                pieces: [],
                exported: [],
              },
              developmentManifest: "not json",
              lock: {
                path: "/package/pnpm-lock.yaml",
                text: "lockfileVersion: '9.0'\nimporters:\n  .: {}\n",
              },
              copied: [],
            },
          }),
        },
        bundler: { bundle: vi.fn<StagedBundlePort["bundle"]>() },
        pages: { render: vi.fn<CataloguePagesPort["render"]>() },
        declarations: { emit: vi.fn<DeclarationFilesPort["emit"]>() },
        writer: { write },
      },
      publicEntries: [],
      packageRoot: "/package",
      outputRoot: "/out",
    });

    expect({ built, written: write.mock.calls }).toEqual({
      built: { outcome: "failed", error: expect.stringMatching(/^FAIL: package.json: /) },
      written: [],
    });
  });

  it("fails naming a dependency published from another floor than the lock holds, before bundling, writing nothing", async () => {
    const bundle = vi.fn<StagedBundlePort["bundle"]>();
    const write = vi.fn<PackageWriterPort["write"]>();

    const built = await buildPackage({
      doers: {
        source: {
          read: vi.fn<PackageSourcePort["read"]>().mockReturnValue({
            outcome: "ok",
            value: {
              plan: {
                entryPoints: [],
                command: "src/hone.js",
                copied: [],
                pieces: [],
                exported: [],
              },
              developmentManifest:
                '{ "version": "0.0.0", "private": true, "type": "module", "description": "Runs disciplines.", "keywords": ["disciplines"], "license": "MIT-0", "author": "Example Author", "engines": { "node": ">=22.18.0" }, "dependencies": { "zod": "^4.4.2" }, "peerDependencies": {}, "peerDependenciesMeta": {} }',
              lock: {
                path: "/package/pnpm-lock.yaml",
                text: "lockfileVersion: '9.0'\nimporters:\n  .:\n    dependencies:\n      zod:\n        specifier: ^4.4.3\n        version: 4.4.3\nsnapshots:\n  zod@4.4.3: {}\n",
              },
              copied: [],
            },
          }),
        },
        bundler: { bundle },
        pages: { render: vi.fn<CataloguePagesPort["render"]>() },
        declarations: { emit: vi.fn<DeclarationFilesPort["emit"]>() },
        writer: { write },
      },
      publicEntries: [],
      packageRoot: "/package",
      outputRoot: "/out",
    });

    expect({ built, bundled: bundle.mock.calls, written: write.mock.calls }).toEqual({
      built: {
        outcome: "failed",
        error:
          "FAIL: the published dependency ranges do not start at the versions pnpm-lock.yaml locks: zod is published as ^4.4.2, whose floor is not the locked 4.4.3",
      },
      bundled: [],
      written: [],
    });
  });

  it("fails with the bundler's failure, writing nothing", async () => {
    const write = vi.fn<PackageWriterPort["write"]>();

    const built = await buildPackage({
      doers: {
        source: {
          read: vi.fn<PackageSourcePort["read"]>().mockReturnValue({
            outcome: "ok",
            value: {
              plan: {
                entryPoints: [],
                command: "src/hone.js",
                copied: [],
                pieces: [],
                exported: [],
              },
              developmentManifest:
                '{ "version": "0.0.0", "private": true, "type": "module", "description": "Runs disciplines.", "keywords": ["disciplines"], "license": "MIT-0", "author": "Example Author", "engines": { "node": ">=22.18.0" }, "dependencies": {}, "peerDependencies": {}, "peerDependenciesMeta": {} }',
              lock: {
                path: "/package/pnpm-lock.yaml",
                text: "lockfileVersion: '9.0'\nimporters:\n  .: {}\n",
              },
              copied: [],
            },
          }),
        },
        bundler: {
          bundle: vi
            .fn<StagedBundlePort["bundle"]>()
            .mockResolvedValue({ outcome: "failed", error: "FAIL: bundle: esbuild stopped" }),
        },
        pages: { render: vi.fn<CataloguePagesPort["render"]>() },
        declarations: { emit: vi.fn<DeclarationFilesPort["emit"]>() },
        writer: { write },
      },
      publicEntries: [],
      packageRoot: "/package",
      outputRoot: "/out",
    });

    expect({ built, written: write.mock.calls }).toEqual({
      built: { outcome: "failed", error: "FAIL: bundle: esbuild stopped" },
      written: [],
    });
  });

  it("fails naming an output that imports a package declared neither as a peer nor as a dependency, writing nothing", async () => {
    const write = vi.fn<PackageWriterPort["write"]>();

    const built = await buildPackage({
      doers: {
        source: {
          read: vi.fn<PackageSourcePort["read"]>().mockReturnValue({
            outcome: "ok",
            value: {
              plan: {
                entryPoints: ["src/hone.ts"],
                command: "src/hone.js",
                copied: [],
                pieces: [],
                exported: [],
              },
              developmentManifest:
                '{ "version": "0.0.0", "private": true, "type": "module", "description": "Runs disciplines.", "keywords": ["disciplines"], "license": "MIT-0", "author": "Example Author", "engines": { "node": ">=22.18.0" }, "dependencies": {}, "peerDependencies": {}, "peerDependenciesMeta": {} }',
              lock: {
                path: "/package/pnpm-lock.yaml",
                text: "lockfileVersion: '9.0'\nimporters:\n  .: {}\n",
              },
              copied: [],
            },
          }),
        },
        bundler: {
          bundle: vi.fn<StagedBundlePort["bundle"]>().mockResolvedValue({
            outcome: "ok",
            value: {
              outputs: [
                {
                  path: "src/hone.js",
                  text: "await run();\n",
                  entryPoint: "src/hone.ts",
                  inputs: ["src/hone.ts"],
                  externalImports: ["levn"],
                },
              ],
              packageRoots: [],
            },
          }),
        },
        pages: { render: vi.fn<CataloguePagesPort["render"]>() },
        declarations: { emit: vi.fn<DeclarationFilesPort["emit"]>() },
        writer: { write },
      },
      publicEntries: [],
      packageRoot: "/package",
      outputRoot: "/out",
    });

    expect({ built, written: write.mock.calls }).toEqual({
      built: {
        outcome: "failed",
        error:
          "FAIL: bundle: an output imports what is neither a node: builtin, a declared peer nor a declared dependency: src/hone.js imports levn",
      },
      written: [],
    });
  });

  it("fails with the catalogue pages' failure, writing nothing", async () => {
    const write = vi.fn<PackageWriterPort["write"]>();

    const built = await buildPackage({
      doers: {
        source: {
          read: vi.fn<PackageSourcePort["read"]>().mockReturnValue({
            outcome: "ok",
            value: {
              plan: {
                entryPoints: [],
                command: "src/hone.js",
                copied: [],
                pieces: [],
                exported: [],
              },
              developmentManifest:
                '{ "version": "0.0.0", "private": true, "type": "module", "description": "Runs disciplines.", "keywords": ["disciplines"], "license": "MIT-0", "author": "Example Author", "engines": { "node": ">=22.18.0" }, "dependencies": {}, "peerDependencies": {}, "peerDependenciesMeta": {} }',
              lock: {
                path: "/package/pnpm-lock.yaml",
                text: "lockfileVersion: '9.0'\nimporters:\n  .: {}\n",
              },
              copied: [],
            },
          }),
        },
        bundler: {
          bundle: vi
            .fn<StagedBundlePort["bundle"]>()
            .mockResolvedValue({ outcome: "ok", value: { outputs: [], packageRoots: [] } }),
        },
        pages: {
          render: vi.fn<CataloguePagesPort["render"]>().mockReturnValue({
            outcome: "failed",
            error: "FAIL: render the catalogue pages: unreadable",
          }),
        },
        declarations: { emit: vi.fn<DeclarationFilesPort["emit"]>() },
        writer: { write },
      },
      publicEntries: [],
      packageRoot: "/package",
      outputRoot: "/out",
    });

    expect({ built, written: write.mock.calls }).toEqual({
      built: { outcome: "failed", error: "FAIL: render the catalogue pages: unreadable" },
      written: [],
    });
  });

  it("fails with the declarations' failure, writing nothing", async () => {
    const write = vi.fn<PackageWriterPort["write"]>();

    const built = await buildPackage({
      doers: {
        source: {
          read: vi.fn<PackageSourcePort["read"]>().mockReturnValue({
            outcome: "ok",
            value: {
              plan: {
                entryPoints: [],
                command: "src/hone.js",
                copied: [],
                pieces: [],
                exported: [],
              },
              developmentManifest:
                '{ "version": "0.0.0", "private": true, "type": "module", "description": "Runs disciplines.", "keywords": ["disciplines"], "license": "MIT-0", "author": "Example Author", "engines": { "node": ">=22.18.0" }, "dependencies": {}, "peerDependencies": {}, "peerDependenciesMeta": {} }',
              lock: {
                path: "/package/pnpm-lock.yaml",
                text: "lockfileVersion: '9.0'\nimporters:\n  .: {}\n",
              },
              copied: [],
            },
          }),
        },
        bundler: {
          bundle: vi
            .fn<StagedBundlePort["bundle"]>()
            .mockResolvedValue({ outcome: "ok", value: { outputs: [], packageRoots: [] } }),
        },
        pages: {
          render: vi
            .fn<CataloguePagesPort["render"]>()
            .mockReturnValue({ outcome: "ok", value: [] }),
        },
        declarations: {
          emit: vi
            .fn<DeclarationFilesPort["emit"]>()
            .mockResolvedValue({ outcome: "failed", error: "FAIL: emit declarations: unreadable" }),
        },
        writer: { write },
      },
      publicEntries: [],
      packageRoot: "/package",
      outputRoot: "/out",
    });

    expect({ built, written: write.mock.calls }).toEqual({
      built: { outcome: "failed", error: "FAIL: emit declarations: unreadable" },
      written: [],
    });
  });

  it("fails naming a shipped page that links to a file the package does not ship, writing nothing", async () => {
    const write = vi.fn<PackageWriterPort["write"]>();

    const built = await buildPackage({
      doers: {
        source: {
          read: vi.fn<PackageSourcePort["read"]>().mockReturnValue({
            outcome: "ok",
            value: {
              plan: {
                entryPoints: [],
                command: "src/hone.js",
                copied: ["README.md"],
                pieces: [],
                exported: [],
              },
              developmentManifest:
                '{ "version": "0.0.0", "private": true, "type": "module", "description": "Runs disciplines.", "keywords": ["disciplines"], "license": "MIT-0", "author": "Example Author", "engines": { "node": ">=22.18.0" }, "dependencies": {}, "peerDependencies": {}, "peerDependenciesMeta": {} }',
              lock: {
                path: "/package/pnpm-lock.yaml",
                text: "lockfileVersion: '9.0'\nimporters:\n  .: {}\n",
              },
              copied: [{ path: "README.md", text: "# Hone\n\n[Proof](tests/walkthrough/)\n" }],
            },
          }),
        },
        bundler: {
          bundle: vi
            .fn<StagedBundlePort["bundle"]>()
            .mockResolvedValue({ outcome: "ok", value: { outputs: [], packageRoots: [] } }),
        },
        pages: {
          render: vi
            .fn<CataloguePagesPort["render"]>()
            .mockReturnValue({ outcome: "ok", value: [] }),
        },
        declarations: {
          emit: vi
            .fn<DeclarationFilesPort["emit"]>()
            .mockResolvedValue({ outcome: "ok", value: [] }),
        },
        writer: { write },
      },
      publicEntries: [],
      packageRoot: "/package",
      outputRoot: "/out",
    });

    expect({ built, written: write.mock.calls }).toEqual({
      built: {
        outcome: "failed",
        error:
          "FAIL: a shipped page links to a file the package does not ship: README.md links to tests/walkthrough",
      },
      written: [],
    });
  });

  it("fails with the writer's failure", async () => {
    const write = vi
      .fn<PackageWriterPort["write"]>()
      .mockReturnValue({ outcome: "failed", error: "FAIL: clear /out: busy" });

    const built = await buildPackage({
      doers: {
        source: {
          read: vi.fn<PackageSourcePort["read"]>().mockReturnValue({
            outcome: "ok",
            value: {
              plan: {
                entryPoints: [],
                command: "src/hone.js",
                copied: [],
                pieces: [],
                exported: [],
              },
              developmentManifest:
                '{ "version": "0.0.0", "private": true, "type": "module", "description": "Runs disciplines.", "keywords": ["disciplines"], "license": "MIT-0", "author": "Example Author", "engines": { "node": ">=22.18.0" }, "dependencies": {}, "peerDependencies": {}, "peerDependenciesMeta": {} }',
              lock: {
                path: "/package/pnpm-lock.yaml",
                text: "lockfileVersion: '9.0'\nimporters:\n  .: {}\n",
              },
              copied: [],
            },
          }),
        },
        bundler: {
          bundle: vi
            .fn<StagedBundlePort["bundle"]>()
            .mockResolvedValue({ outcome: "ok", value: { outputs: [], packageRoots: [] } }),
        },
        pages: {
          render: vi
            .fn<CataloguePagesPort["render"]>()
            .mockReturnValue({ outcome: "ok", value: [] }),
        },
        declarations: {
          emit: vi
            .fn<DeclarationFilesPort["emit"]>()
            .mockResolvedValue({ outcome: "ok", value: [] }),
        },
        writer: { write },
      },
      publicEntries: [],
      packageRoot: "/package",
      outputRoot: "/out",
    });

    expect(built).toEqual({ outcome: "failed", error: "FAIL: clear /out: busy" });
  });
});
