import type { ProcessPort } from "../../src/application/ports/host/process-port.ts";
import {
  type ConventionalSubject,
  conventionalSubjectOf,
} from "../commit-subject/conventional-subject.ts";
import { mapSubjectRejectionToText } from "./subject-rejection-text.ts";

const USAGE = "usage: pull-request-title <title>\n";

const readingText = (request: { readonly subject: ConventionalSubject }): string =>
  `pull request title: ${request.subject.type}, ${request.subject.scope === undefined ? "no scope" : `${request.subject.scope} scope`}, ${request.subject.compatibility}`;

export const runPullRequestTitleCheck = (request: { readonly process: ProcessPort }): void => {
  const [title, ...unexpectedArguments] = request.process.arguments;
  if (title === undefined || unexpectedArguments.length > 0) {
    request.process.writeError({ text: USAGE });
    request.process.exitWith({ code: 2 });
    return;
  }
  const subject = conventionalSubjectOf({ subject: title });
  if (subject.outcome === "failed") {
    request.process.writeError({
      text: `${mapSubjectRejectionToText({ title, rejection: subject.error })}\n`,
    });
    request.process.exitWith({ code: 1 });
    return;
  }
  request.process.writeOut({ text: `${readingText({ subject: subject.value })}\n` });
  request.process.exitWith({ code: 0 });
};
