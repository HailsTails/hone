import { assert, describe, expect, it, vi } from "vitest";

import type { AbsolutePath } from "../../domain/repository/absolute-path-types.ts";
import { createAbsoluteRoot } from "../../domain/repository/absolute-path.ts";
import { createRepoPath } from "../../domain/repository/repo-path.ts";
import type { ProjectedFile, ProjectionEntry } from "../../domain/runner/checks-run-report.ts";
import { everyOk } from "../../domain/settings/every-ok.ts";
import type { FileRemovalPort } from "../ports/file-system/file-removal-port.ts";
import type { FileTextPort } from "../ports/file-system/file-text-port.ts";
import type { PathPort } from "../ports/host/path-port.ts";
import { applyProjectionEntries } from "./apply-projection-entries.ts";

const REPO = "/repo";

const FILE_PATH = "hone.eslint.mjs";

const FILE = {
  kind: "write",
  text: "export default [];\n",
} satisfies Omit<ProjectedFile, "file">;

const POSIX_PATH: Pick<PathPort, "join"> = {
  join: vi.fn<PathPort["join"]>().mockReturnValue("/repo/hone.eslint.mjs"),
};

const fileTextAbsent = (): FileTextPort => ({
  exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("absent"),
  read: vi.fn<FileTextPort["read"]>(),
  write: vi.fn<FileTextPort["write"]>().mockReturnValue({ outcome: "ok", value: undefined }),
});

const fileTextHolding = (request: { readonly current: string }): FileTextPort => ({
  exists: vi.fn<FileTextPort["exists"]>().mockReturnValue("present"),
  read: vi.fn<FileTextPort["read"]>().mockReturnValue({ outcome: "ok", value: request.current }),
  write: vi.fn<FileTextPort["write"]>().mockReturnValue({ outcome: "ok", value: undefined }),
});

const applyEntries = (request: {
  readonly repoRoot: AbsolutePath;
  readonly fileText: FileTextPort;
  readonly files: readonly ProjectionEntry[];
}) =>
  applyProjectionEntries({
    fileText: request.fileText,
    fileRemoval: { remove: vi.fn() },
    path: POSIX_PATH,
    repoRoot: request.repoRoot,
    files: request.files,
  });

describe("applyProjectionEntries", () => {
  it("removes a projected file and reports it removed", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const file = createRepoPath("hone.eslint.ts");
    assert(file.outcome === "ok");
    const remove = vi
      .fn<FileRemovalPort["remove"]>()
      .mockReturnValue({ outcome: "ok", value: undefined });
    const join = vi.fn<PathPort["join"]>().mockReturnValue("/repo/hone.eslint.ts");
    const fileText = fileTextAbsent();

    const written = applyProjectionEntries({
      fileText,
      fileRemoval: { remove },
      path: { join },
      repoRoot: repo.value,
      files: [{ kind: "remove", file: file.value }],
    });

    expect(written).toEqual({ outcome: "ok", value: [{ path: file.value, effect: "removed" }] });
    expect(join).toHaveBeenCalledExactlyOnceWith({ segments: ["/repo", file.value] });
    expect(remove).toHaveBeenCalledExactlyOnceWith({ path: "/repo/hone.eslint.ts" });
    expect(fileText.write).not.toHaveBeenCalled();
  });

  it("reports the remove failure against the projected file", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const file = createRepoPath("hone.eslint.ts");
    assert(file.outcome === "ok");
    const remove = vi.fn<FileRemovalPort["remove"]>().mockReturnValue({
      outcome: "failed",
      error: {
        kind: "unremovable",
        path: "/repo/hone.eslint.ts",
        detail: { kind: "parser-text", parser: "node", text: "EACCES" },
      },
    });

    const written = applyProjectionEntries({
      fileText: fileTextAbsent(),
      fileRemoval: { remove },
      path: { join: vi.fn<PathPort["join"]>().mockReturnValue("/repo/hone.eslint.ts") },
      repoRoot: repo.value,
      files: [{ kind: "remove", file: file.value }],
    });

    expect(written).toEqual({
      outcome: "failed",
      error: {
        context: "shared",
        failure: {
          kind: "file-unremovable",
          file: "hone.eslint.ts",
          detail: { kind: "parser-text", parser: "node", text: "EACCES" },
        },
      },
    });
  });

  it("keeps the previous projection when a replacement cannot be written", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const paths = everyOk({
      entries: ["hone.eslint.ts", FILE_PATH] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [staleFile, projectedFile] = paths.value;
    const remove = vi.fn<FileRemovalPort["remove"]>();
    const fileText = {
      ...fileTextAbsent(),
      write: vi.fn<FileTextPort["write"]>().mockReturnValue({
        outcome: "failed",
        error: {
          kind: "unwritable",
          path: "/repo/hone.eslint.mjs",
          detail: { kind: "parser-text", parser: "node", text: "ENOSPC" },
        },
      }),
    };

    const written = applyProjectionEntries({
      fileText,
      fileRemoval: { remove },
      path: POSIX_PATH,
      repoRoot: repo.value,
      files: [
        { kind: "remove", file: staleFile },
        { ...FILE, file: projectedFile },
      ],
    });

    expect(written).toEqual({
      outcome: "failed",
      error: {
        context: "shared",
        failure: {
          kind: "file-unwritable",
          path: "/repo/hone.eslint.mjs",
          detail: { kind: "parser-text", parser: "node", text: "ENOSPC" },
        },
      },
    });
    expect(remove).not.toHaveBeenCalled();
  });

  it("writes a file the repository does not hold, and reports it written", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const file = createRepoPath(FILE_PATH);
    assert(file.outcome === "ok");
    const fileText = fileTextAbsent();

    const outcome = applyEntries({
      repoRoot: repo.value,
      fileText,
      files: [{ ...FILE, file: file.value }],
    });
    const writes = vi.mocked(fileText.write).mock.calls;

    expect({
      outcome,
      writes,
    }).toEqual({
      outcome: { outcome: "ok", value: [{ path: "hone.eslint.mjs", effect: "written" }] },
      writes: [[{ path: "/repo/hone.eslint.mjs", text: "export default [];\n" }]],
    });
  });

  it("writes a file whose text differs, and reports it written", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const file = createRepoPath(FILE_PATH);
    assert(file.outcome === "ok");
    const fileText = fileTextHolding({ current: "export default [{}];\n" });

    const outcome = applyEntries({
      repoRoot: repo.value,
      fileText,
      files: [{ ...FILE, file: file.value }],
    });
    const writes = vi.mocked(fileText.write).mock.calls;

    expect({
      outcome,
      writes,
    }).toEqual({
      outcome: { outcome: "ok", value: [{ path: "hone.eslint.mjs", effect: "written" }] },
      writes: [[{ path: "/repo/hone.eslint.mjs", text: "export default [];\n" }]],
    });
  });

  it("leaves a file already holding the text, and reports it unchanged", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const file = createRepoPath(FILE_PATH);
    assert(file.outcome === "ok");
    const fileText = fileTextHolding({ current: "export default [];\n" });

    const outcome = applyEntries({
      repoRoot: repo.value,
      fileText,
      files: [{ ...FILE, file: file.value }],
    });
    const writes = vi.mocked(fileText.write).mock.calls;

    expect({
      outcome,
      writes,
    }).toEqual({
      outcome: { outcome: "ok", value: [{ path: "hone.eslint.mjs", effect: "unchanged" }] },
      writes: [],
    });
  });

  it("reads a file with Windows line endings as the same text", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const file = createRepoPath(FILE_PATH);
    assert(file.outcome === "ok");
    const fileText = fileTextHolding({ current: "export default [];\r\n" });

    const written = applyEntries({
      repoRoot: repo.value,
      fileText,
      files: [{ ...FILE, file: file.value }],
    });

    expect(written).toEqual({
      outcome: "ok",
      value: [{ path: "hone.eslint.mjs", effect: "unchanged" }],
    });
  });

  it("writes nothing and reports nothing when there are no files", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const fileText = fileTextAbsent();

    const outcome = applyEntries({ repoRoot: repo.value, fileText, files: [] });
    const writes = vi.mocked(fileText.write).mock.calls;

    expect({
      outcome,
      writes,
    }).toEqual({ outcome: { outcome: "ok", value: [] }, writes: [] });
  });

  it("fails as a file unreadable when the existing file cannot be read", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const file = createRepoPath(FILE_PATH);
    assert(file.outcome === "ok");
    const fileText: FileTextPort = {
      ...fileTextHolding({ current: "x" }),
      read: vi.fn<FileTextPort["read"]>().mockReturnValue({
        outcome: "failed",
        error: {
          kind: "unreadable",
          path: "/repo/hone.eslint.mjs",
          detail: { kind: "parser-text", parser: "node", text: "EACCES" },
        },
      }),
    };

    const written = applyEntries({
      repoRoot: repo.value,
      fileText,
      files: [{ ...FILE, file: file.value }],
    });

    expect(written).toEqual({
      outcome: "failed",
      error: {
        context: "shared",
        failure: {
          kind: "file-unreadable",
          path: "/repo/hone.eslint.mjs",
          detail: { kind: "parser-text", parser: "node", text: "EACCES" },
        },
      },
    });
  });

  it("fails as a file unwritable when the file cannot be written", () => {
    const repo = createAbsoluteRoot(REPO);
    assert(repo.outcome === "ok");
    const file = createRepoPath(FILE_PATH);
    assert(file.outcome === "ok");
    const fileText: FileTextPort = {
      ...fileTextAbsent(),
      write: vi.fn<FileTextPort["write"]>().mockReturnValue({
        outcome: "failed",
        error: {
          kind: "unwritable",
          path: "/repo/hone.eslint.mjs",
          detail: { kind: "parser-text", parser: "node", text: "ENOSPC" },
        },
      }),
    };

    const written = applyEntries({
      repoRoot: repo.value,
      fileText,
      files: [{ ...FILE, file: file.value }],
    });

    expect(written).toEqual({
      outcome: "failed",
      error: {
        context: "shared",
        failure: {
          kind: "file-unwritable",
          path: "/repo/hone.eslint.mjs",
          detail: { kind: "parser-text", parser: "node", text: "ENOSPC" },
        },
      },
    });
  });
});
