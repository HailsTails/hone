import type { FileNotInGit } from "../../domain/report/run-report.ts";

export const mapFileNotInGitToLine = (request: { readonly notInGit: FileNotInGit }): string => {
  const { notInGit } = request;
  switch (notInGit.kind) {
    case "file":
      return notInGit.path;
    case "unlisted":
      return `git could not list them: ${notInGit.failure.command}: ${notInGit.failure.detail}`;
  }
};
