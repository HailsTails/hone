import { describe, expect, it } from "vitest";

import {
  mapManifestToDependencyPins,
  mapPinsToPublishedRanges,
  packageVersionOf,
  peerKindsOf,
  peerNamesOf,
  publishManifestOf,
} from "./published-manifest.ts";

const DEVELOPMENT_MANIFEST = `{
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "description": "Runs disciplines.",
  "keywords": [
    "disciplines",
    "code-quality"
  ],
  "author": "Example Author",
  "license": "MIT-0",
  "engines": {
    "node": ">=22.18.0"
  },
  "scripts": {
    "test": "vitest run"
  },
  "dependencies": {
    "zod": "4.4.3"
  },
  "peerDependencies": {
    "eslint": "^9.28.0 || ^10.0.0",
    "typescript": ">=4.8.4 <7.0.0"
  },
  "peerDependenciesMeta": {
    "eslint": {
      "optional": true
    }
  },
  "devDependencies": {
    "vitest": "4.1.11"
  }
}`;

const published = (developmentManifest: string) =>
  publishManifestOf({
    developmentManifest,
    identity: {
      name: "Provisional",
      packageName: "provisional-core",
      reservedEslintNamespace: "provisional-core",
      command: "provisional",
      ownRuleSet: "provisional",
      description: "Checks a repository against its disciplines.",
      repository: "https://github.com/example/provisional",
      unrelatedNpmPackage: "provisional",
    },
    command: "src/hone.js",
    files: ["LICENSE", "chunks", "core", "mechanisms"],
    exported: [
      "mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.js",
      { specifier: "src/old-plugin.js", module: "src/shared-plugin.js" },
    ],
    typed: [
      { subpath: "audit", declaration: "api/audit.d.ts", module: "api/audit.mjs" },
      { subpath: "rule-set", declaration: "api/rule-set.d.ts", module: "api/rule-set.mjs" },
    ],
    nodeRange: "^22.18.0 || >=24",
  });

describe("publishManifestOf", () => {
  it("names, describes, tags and credits the package for consumers, links its repository, home page and issues so npm trusted publishing can match the repository, publishes publicly so a scoped name is not restricted, names its one command, exposes only its manifest, each typed entry with its declaration under the types condition and its module as the default, and the modules a projection imports by bare path, carries the optional peers, and declares each dependency as a caret range from the version the development manifest pins", () => {
    const publication = published(DEVELOPMENT_MANIFEST);

    expect(publication).toEqual({
      outcome: "ok",
      value: `{
  "name": "provisional-core",
  "version": "0.0.0",
  "description": "Checks a repository against its disciplines.",
  "keywords": [
    "disciplines",
    "code-quality"
  ],
  "license": "MIT-0",
  "author": "Example Author",
  "repository": {
    "type": "git",
    "url": "git+https://github.com/example/provisional.git"
  },
  "homepage": "https://github.com/example/provisional#readme",
  "bugs": {
    "url": "https://github.com/example/provisional/issues"
  },
  "publishConfig": {
    "access": "public"
  },
  "type": "module",
  "bin": {
    "provisional": "src/hone.js"
  },
  "exports": {
    "./package.json": "./package.json",
    "./audit": {
      "types": "./api/audit.d.ts",
      "default": "./api/audit.mjs"
    },
    "./rule-set": {
      "types": "./api/rule-set.d.ts",
      "default": "./api/rule-set.mjs"
    },
    "./mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.js": "./mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.js",
    "./src/old-plugin.js": "./src/shared-plugin.js"
  },
  "files": [
    "LICENSE",
    "chunks",
    "core",
    "mechanisms"
  ],
  "engines": {
    "node": "^22.18.0 || >=24"
  },
  "dependencies": {
    "zod": "^4.4.3"
  },
  "peerDependencies": {
    "eslint": "^9.28.0 || ^10.0.0",
    "typescript": ">=4.8.4 <7.0.0"
  },
  "peerDependenciesMeta": {
    "eslint": {
      "optional": true
    }
  }
}
`,
    });
  });

  it("publishes the dependencies block 2.3.0 published when the development manifest pins the versions 2.3.0 locked", () => {
    const developmentManifest = `{
  "version": "2.3.0",
  "keywords": ["code-quality"],
  "author": "Example Author",
  "license": "MIT-0",
  "dependencies": {
    "@eslint/plugin-kit": "0.7.3",
    "jsonc-parser": "3.3.1",
    "zod": "4.6.6"
  },
  "peerDependencies": {
    "typescript": ">=4.8.4 <7.0.0"
  },
  "peerDependenciesMeta": {}
}`;

    const publication = published(developmentManifest);

    expect(publication).toEqual({
      outcome: "ok",
      value: `{
  "name": "provisional-core",
  "version": "2.3.0",
  "description": "Checks a repository against its disciplines.",
  "keywords": [
    "code-quality"
  ],
  "license": "MIT-0",
  "author": "Example Author",
  "repository": {
    "type": "git",
    "url": "git+https://github.com/example/provisional.git"
  },
  "homepage": "https://github.com/example/provisional#readme",
  "bugs": {
    "url": "https://github.com/example/provisional/issues"
  },
  "publishConfig": {
    "access": "public"
  },
  "type": "module",
  "bin": {
    "provisional": "src/hone.js"
  },
  "exports": {
    "./package.json": "./package.json",
    "./audit": {
      "types": "./api/audit.d.ts",
      "default": "./api/audit.mjs"
    },
    "./rule-set": {
      "types": "./api/rule-set.d.ts",
      "default": "./api/rule-set.mjs"
    },
    "./mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.js": "./mechanisms/eslint/CD-14/cd14/cd14.eslint-plugin.js",
    "./src/old-plugin.js": "./src/shared-plugin.js"
  },
  "files": [
    "LICENSE",
    "chunks",
    "core",
    "mechanisms"
  ],
  "engines": {
    "node": "^22.18.0 || >=24"
  },
  "dependencies": {
    "@eslint/plugin-kit": "^0.7.3",
    "jsonc-parser": "^3.3.1",
    "zod": "^4.6.6"
  },
  "peerDependencies": {
    "typescript": ">=4.8.4 <7.0.0"
  },
  "peerDependenciesMeta": {}
}
`,
    });
  });

  it.each([
    {
      field: "peerDependencies",
      manifest: `{
  "version": "0.0.0",
  "keywords": [
    "disciplines",
    "code-quality"
  ],
  "author": "Example Author",
  "license": "MIT-0",
  "dependencies": {
    "zod": "^4.4.3"
  },
  "peerDependenciesMeta": {
    "eslint": {
      "optional": true
    }
  }
}`,
    },
    {
      field: "dependencies",
      manifest: `{
  "version": "0.0.0",
  "keywords": [
    "disciplines",
    "code-quality"
  ],
  "author": "Example Author",
  "license": "MIT-0",
  "peerDependencies": {
    "eslint": "^9.28.0 || ^10.0.0",
    "typescript": ">=4.8.4 <7.0.0"
  },
  "peerDependenciesMeta": {
    "eslint": {
      "optional": true
    }
  }
}`,
    },
    {
      field: "keywords",
      manifest: `{
  "version": "0.0.0",
  "author": "Example Author",
  "license": "MIT-0",
  "dependencies": {
    "zod": "^4.4.3"
  },
  "peerDependencies": {
    "eslint": "^9.28.0 || ^10.0.0",
    "typescript": ">=4.8.4 <7.0.0"
  },
  "peerDependenciesMeta": {
    "eslint": {
      "optional": true
    }
  }
}`,
    },
    {
      field: "author",
      manifest: `{
  "version": "0.0.0",
  "keywords": [
    "disciplines",
    "code-quality"
  ],
  "license": "MIT-0",
  "dependencies": {
    "zod": "^4.4.3"
  },
  "peerDependencies": {
    "eslint": "^9.28.0 || ^10.0.0",
    "typescript": ">=4.8.4 <7.0.0"
  },
  "peerDependenciesMeta": {
    "eslint": {
      "optional": true
    }
  }
}`,
    },
  ])("names the development manifest invalid without $field", ({ manifest }) => {
    const publication = published(manifest);

    expect(publication).toMatchObject({ outcome: "failed", error: { kind: "manifest-invalid" } });
  });

  it("names the development manifest invalid when it is not JSON", () => {
    const manifest = published("{");

    expect(manifest).toMatchObject({
      outcome: "failed",
      error: { kind: "manifest-invalid" },
    });
  });
});

describe("peerNamesOf", () => {
  it("names each declared peer", () => {
    const peers = peerNamesOf({ developmentManifest: DEVELOPMENT_MANIFEST });

    expect(peers).toEqual({
      outcome: "ok",
      value: ["eslint", "typescript"],
    });
  });

  it("names the development manifest invalid when it declares no peers", () => {
    const peers = peerNamesOf({ developmentManifest: "{}" });

    expect(peers).toMatchObject({
      outcome: "failed",
      error: { kind: "manifest-invalid" },
    });
  });
});

describe("peerKindsOf", () => {
  it("names each declared peer optional when its meta marks it so, and required otherwise", () => {
    const kinds = peerKindsOf({ developmentManifest: DEVELOPMENT_MANIFEST });

    expect(kinds).toEqual({
      outcome: "ok",
      value: { eslint: "optional", typescript: "required" },
    });
  });

  it("names every declared peer required when the manifest has no peer metadata", () => {
    const kinds = peerKindsOf({
      developmentManifest: '{ "peerDependencies": { "typescript": ">=4.8.4" } }',
    });

    expect(kinds).toEqual({
      outcome: "ok",
      value: { typescript: "required" },
    });
  });

  it("names the development manifest invalid when it declares no peers", () => {
    const kinds = peerKindsOf({ developmentManifest: "{}" });

    expect(kinds).toMatchObject({
      outcome: "failed",
      error: { kind: "manifest-invalid" },
    });
  });
});

describe("mapManifestToDependencyPins", () => {
  it("reads each runtime dependency at the version the development manifest pins, leaving out development ones", () => {
    const pins = mapManifestToDependencyPins({ developmentManifest: DEVELOPMENT_MANIFEST });

    expect(pins).toEqual({ outcome: "ok", value: { zod: "4.4.3" } });
  });

  it("names the development manifest invalid when it declares no dependencies", () => {
    const pins = mapManifestToDependencyPins({ developmentManifest: "{}" });

    expect(pins).toMatchObject({
      outcome: "failed",
      error: { kind: "manifest-invalid" },
    });
  });
});

describe("mapPinsToPublishedRanges", () => {
  it("publishes each pinned version as a caret range starting at that version", () => {
    const pins = { "@eslint/plugin-kit": "0.7.3", zod: "4.6.6" };

    const ranges = mapPinsToPublishedRanges({ pins });

    expect(ranges).toEqual({ "@eslint/plugin-kit": "^0.7.3", zod: "^4.6.6" });
  });
});

describe("packageVersionOf", () => {
  it("reads the version the package is built at", () => {
    const version = packageVersionOf({ developmentManifest: DEVELOPMENT_MANIFEST });

    expect(version).toEqual({
      outcome: "ok",
      value: "0.0.0",
    });
  });

  it("names the development manifest invalid when it declares no version", () => {
    const version = packageVersionOf({ developmentManifest: "{}" });

    expect(version).toMatchObject({
      outcome: "failed",
      error: { kind: "manifest-invalid" },
    });
  });
});
