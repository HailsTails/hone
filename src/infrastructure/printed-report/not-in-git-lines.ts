import type { FileNotInGit } from "../../domain/report/run-report.ts";
import { mapGitFaultToText } from "./git-fault-text.ts";
import { quoted } from "./printed-text.ts";

export const mapFileNotInGitToLine = (request: { readonly notInGit: FileNotInGit }): string => {
  const { notInGit } = request;
  switch (notInGit.kind) {
    case "file":
      return notInGit.path;
    case "unheld":
      return `${quoted({ text: notInGit.name })}, a name Hone can't hold as a repository path`;
    case "unlisted":
      return `git could not list them: ${notInGit.failure.command}: ${mapGitFaultToText(notInGit.failure)}`;
  }
};
