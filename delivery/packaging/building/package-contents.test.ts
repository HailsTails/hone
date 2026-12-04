import { describe, expect, it } from "vitest";

import { createPackageContents } from "./package-contents.ts";

describe("createPackageContents", () => {
  it("ships exactly the published manifest, the bundle, the copied files, the pages, the pieces and the declarations", () => {
    const contents = createPackageContents({
      plan: {
        entryPoints: ["src/hone.ts"],
        command: "src/hone.js",
        copied: ["README.md"],
        pieces: [{ path: "src/engines/walker/loops/piece.json", text: "{}" }],
        exported: [],
      },
      bundle: {
        outputs: [
          {
            path: "src/hone.js",
            text: "await run();\n",
            entryPoint: "src/hone.ts",
            inputs: ["src/hone.ts"],
            externalImports: [],
          },
        ],
        packageRoots: [],
      },
      copied: [{ path: "README.md", text: "# Hone\n" }],
      pages: [{ path: "rules/rules.md", text: "# Rules\n" }],
      declarations: [{ path: "src/walker.d.ts", text: "export {};\n" }],
      developmentManifest:
        '{ "version": "0.0.0", "private": true, "type": "module", "description": "Runs disciplines.", "keywords": ["disciplines"], "license": "MIT-0", "author": "Example Author", "engines": { "node": ">=22.18.0" }, "dependencies": {}, "peerDependencies": {}, "peerDependenciesMeta": {} }',
      version: "0.0.0",
      typedEntries: [],
    });

    expect(contents).toEqual({
      outcome: "ok",
      value: [
        {
          path: "package.json",
          text: '{\n  "name": "@hailstails/hone",\n  "version": "0.0.0",\n  "description": "Checks a repository against the disciplines it selects, applies its recorded exceptions and prints one verdict.",\n  "keywords": [\n    "disciplines"\n  ],\n  "license": "MIT-0",\n  "author": "Example Author",\n  "repository": {\n    "type": "git",\n    "url": "git+https://github.com/HailsTails/hone.git"\n  },\n  "homepage": "https://github.com/HailsTails/hone#readme",\n  "bugs": {\n    "url": "https://github.com/HailsTails/hone/issues"\n  },\n  "publishConfig": {\n    "access": "public"\n  },\n  "type": "module",\n  "bin": {\n    "hone": "src/hone.js"\n  },\n  "exports": {\n    "./package.json": "./package.json"\n  },\n  "files": [\n    "README.md",\n    "rules",\n    "src"\n  ],\n  "engines": {\n    "node": "^22.18.0 || >=24"\n  },\n  "dependencies": {},\n  "peerDependencies": {},\n  "peerDependenciesMeta": {}\n}\n',
        },
        { path: "src/hone.js", text: "await run();\n" },
        { path: "README.md", text: "# Hone\n" },
        { path: "rules/rules.md", text: "# Rules\n" },
        { path: "src/engines/walker/loops/piece.json", text: "{}" },
        { path: "src/walker.d.ts", text: "export {};\n" },
      ],
    });
  });

  it("fails naming a shipped page that links to a file the package does not ship", () => {
    const contents = createPackageContents({
      plan: { entryPoints: [], command: "src/hone.js", copied: [], pieces: [], exported: [] },
      bundle: { outputs: [], packageRoots: [] },
      copied: [{ path: "README.md", text: "# Hone\n\n[Proof](tests/walkthrough/)\n" }],
      pages: [],
      declarations: [],
      developmentManifest:
        '{ "version": "0.0.0", "private": true, "type": "module", "description": "Runs disciplines.", "keywords": ["disciplines"], "license": "MIT-0", "author": "Example Author", "engines": { "node": ">=22.18.0" }, "dependencies": {}, "peerDependencies": {}, "peerDependenciesMeta": {} }',
      version: "0.0.0",
      typedEntries: [],
    });

    expect(contents).toEqual({
      outcome: "failed",
      error:
        "FAIL: a shipped page links to a file the package does not ship: README.md links to tests/walkthrough",
    });
  });

  it("fails naming a guide page that names the version being built", () => {
    const contents = createPackageContents({
      plan: { entryPoints: [], command: "src/hone.js", copied: [], pieces: [], exported: [] },
      bundle: { outputs: [], packageRoots: [] },
      copied: [{ path: "README.md", text: "# Hone\n\nVersion 0.0.0.\n" }],
      pages: [],
      declarations: [],
      developmentManifest:
        '{ "version": "0.0.0", "private": true, "type": "module", "description": "Runs disciplines.", "keywords": ["disciplines"], "license": "MIT-0", "author": "Example Author", "engines": { "node": ">=22.18.0" }, "dependencies": {}, "peerDependencies": {}, "peerDependenciesMeta": {} }',
      version: "0.0.0",
      typedEntries: [],
    });

    expect(contents).toEqual({
      outcome: "failed",
      error:
        "FAIL: a shipped page names a Hone version, which goes stale on the next release: README.md names 0.0.0",
    });
  });

  it("ships the changelog the release writes, though it names the version being built", () => {
    const contents = createPackageContents({
      plan: { entryPoints: [], command: "src/hone.js", copied: [], pieces: [], exported: [] },
      bundle: { outputs: [], packageRoots: [] },
      copied: [{ path: "CHANGELOG.md", text: "# Changelog\n\n## 0.0.0\n" }],
      pages: [],
      declarations: [],
      developmentManifest:
        '{ "version": "0.0.0", "private": true, "type": "module", "description": "Runs disciplines.", "keywords": ["disciplines"], "license": "MIT-0", "author": "Example Author", "engines": { "node": ">=22.18.0" }, "dependencies": {}, "peerDependencies": {}, "peerDependenciesMeta": {} }',
      version: "0.0.0",
      typedEntries: [],
    });

    expect(contents).toEqual({
      outcome: "ok",
      value: [
        {
          path: "package.json",
          text: '{\n  "name": "@hailstails/hone",\n  "version": "0.0.0",\n  "description": "Checks a repository against the disciplines it selects, applies its recorded exceptions and prints one verdict.",\n  "keywords": [\n    "disciplines"\n  ],\n  "license": "MIT-0",\n  "author": "Example Author",\n  "repository": {\n    "type": "git",\n    "url": "git+https://github.com/HailsTails/hone.git"\n  },\n  "homepage": "https://github.com/HailsTails/hone#readme",\n  "bugs": {\n    "url": "https://github.com/HailsTails/hone/issues"\n  },\n  "publishConfig": {\n    "access": "public"\n  },\n  "type": "module",\n  "bin": {\n    "hone": "src/hone.js"\n  },\n  "exports": {\n    "./package.json": "./package.json"\n  },\n  "files": [\n    "CHANGELOG.md"\n  ],\n  "engines": {\n    "node": "^22.18.0 || >=24"\n  },\n  "dependencies": {},\n  "peerDependencies": {},\n  "peerDependenciesMeta": {}\n}\n',
        },
        { path: "CHANGELOG.md", text: "# Changelog\n\n## 0.0.0\n" },
      ],
    });
  });

  it("still fails naming a guide page that names the version when the changelog ships beside it", () => {
    const contents = createPackageContents({
      plan: { entryPoints: [], command: "src/hone.js", copied: [], pieces: [], exported: [] },
      bundle: { outputs: [], packageRoots: [] },
      copied: [
        { path: "CHANGELOG.md", text: "# Changelog\n\n## 0.0.0\n" },
        { path: "README.md", text: "# Hone\n\nVersion 0.0.0.\n" },
      ],
      pages: [],
      declarations: [],
      developmentManifest:
        '{ "version": "0.0.0", "private": true, "type": "module", "description": "Runs disciplines.", "keywords": ["disciplines"], "license": "MIT-0", "author": "Example Author", "engines": { "node": ">=22.18.0" }, "dependencies": {}, "peerDependencies": {}, "peerDependenciesMeta": {} }',
      version: "0.0.0",
      typedEntries: [],
    });

    expect(contents).toEqual({
      outcome: "failed",
      error:
        "FAIL: a shipped page names a Hone version, which goes stale on the next release: README.md names 0.0.0",
    });
  });
});
