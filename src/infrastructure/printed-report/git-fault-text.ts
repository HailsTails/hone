import type { GitFault } from "../../domain/repository/git-fault.ts";
import {
  type FailureFieldsTable,
  mapFailureToFields,
} from "./load-failures/failure-fields-table.ts";
import { quoted } from "./printed-text.ts";

const GIT_FAULT_FIELDS: FailureFieldsTable<GitFault, unknown> = {
  "parser-text": ({ failure }) => [failure.text],
  unconverted: ({ failure }) => [failure.text],
  "ended-by-signal": ({ failure }) => ["git was ended by signal", failure.signal],
  "path-not-a-repo-path": ({ failure }) => [
    "git listed a path that is not a repo path:",
    failure.path,
  ],
  "commit-name-incomplete": () => ["git did not return one complete lowercase commit name"],
  "rename-listing-incomplete": () => [
    "git diff did not return a complete NUL-separated name-status listing",
  ],
};

export const mapGitFaultToText = (request: { readonly fault: GitFault }): string =>
  mapFailureToFields({ table: GIT_FAULT_FIELDS, wording: { failure: request.fault } }).join(" ");

const mapTextToFirstLine = (request: { readonly text: string }): string =>
  request.text
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line.length > 0) ?? "";

type GitReason = { readonly words: "git" | "cause"; readonly line: string };

const GIT_FAULT_WORDS: Readonly<Record<GitFault["kind"], GitReason["words"]>> = {
  "parser-text": "git",
  unconverted: "cause",
  "ended-by-signal": "cause",
  "path-not-a-repo-path": "cause",
  "commit-name-incomplete": "cause",
  "rename-listing-incomplete": "cause",
};

const GIT_REASON_LEADS: Readonly<Record<GitReason["words"], string>> = {
  git: "and said",
  cause: "because of",
};

export const mapGitFaultToReason = (request: { readonly fault: GitFault }): GitReason => ({
  words: GIT_FAULT_WORDS[request.fault.kind],
  line: mapTextToFirstLine({ text: mapGitFaultToText(request) }),
});

export const mapGitFaultToReasonText = (request: { readonly fault: GitFault }): string => {
  const { words, line } = mapGitFaultToReason(request);
  return `${GIT_REASON_LEADS[words]} ${quoted({ text: line })}`;
};
