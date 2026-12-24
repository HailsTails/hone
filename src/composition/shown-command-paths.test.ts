import { describe, expect, it, vi } from "vitest";

import type { FileTextPort } from "../application/ports/file-system/file-text-port.ts";
import type { LoadFailure } from "../domain/command-line/load-failure.ts";
import { absolutePathSchema } from "../infrastructure/content-files/absolute-path.ts";
import { createPathPort } from "../infrastructure/node/path-port.ts";
import { withShownPaths } from "./shown-command-paths.ts";

const PATHS = {
  path: createPathPort({ flavour: "posix", workingDirectory: () => "/" }),
  fileText: {
    read: vi.fn<FileTextPort["read"]>().mockReturnValue({
      outcome: "failed",
      error: { kind: "unreadable", path: "package.json", detail: "no such file" },
    }),
    exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
    write: vi.fn<FileTextPort["write"]>(),
  },
  repoRoot: absolutePathSchema.parse("/repo"),
};

const UNRESOLVED: LoadFailure = {
  kind: "install-root-unresolvable",
  url: "data:text/javascript,",
  cause: { kind: "entry-unresolved", detail: "the text is not a file: URL" },
};

describe("withShownPaths", () => {
  it("gives a run's value as it is", () => {
    const run = { outcome: "ok", value: "split" } as const;

    const shown = withShownPaths({
      ...PATHS,
      installRoot: { outcome: "failed", error: UNRESOLVED },
      run,
    });

    expect(shown).toBe(run);
  });

  it.each([
    { name: "found", installRoot: absolutePathSchema.parse("/repo/node_modules/hone") },
    { name: "found outside the repository", installRoot: absolutePathSchema.parse("/hone") },
  ])("shows a failure's path from the repository, with the install $name", ({ installRoot }) => {
    const shown = withShownPaths({
      ...PATHS,
      installRoot: { outcome: "ok", value: installRoot },
      run: {
        outcome: "failed",
        error: { kind: "file-unwritable", path: "/repo/hone-records/a.json", detail: "read-only" },
      },
    });

    expect(shown).toEqual({
      outcome: "failed",
      error: { kind: "file-unwritable", path: "hone-records/a.json", detail: "read-only" },
    });
  });

  it("shows a failure's path from the repository when the install can't be found", () => {
    const shown = withShownPaths({
      ...PATHS,
      installRoot: { outcome: "failed", error: UNRESOLVED },
      run: {
        outcome: "failed",
        error: { kind: "file-unwritable", path: "/repo/hone-records/a.json", detail: "read-only" },
      },
    });

    expect(shown).toEqual({
      outcome: "failed",
      error: { kind: "file-unwritable", path: "hone-records/a.json", detail: "read-only" },
    });
  });
});
