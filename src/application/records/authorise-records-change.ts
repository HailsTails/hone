import type { RecordsChange } from "../../domain/records/debt/records-change.ts";
import type { AuthoriseOutcome } from "../ports/authorising.ts";

export const mapAuthoriseOutcomeToRecordsChange = (outcome: AuthoriseOutcome): RecordsChange => {
  switch (outcome.intent) {
    case "add":
      return outcome.authorising.judged === "accepted" ? "changed" : "unchanged";
    case "repoint":
      return outcome.repointing.judged === "repointed" ? "changed" : "unchanged";
  }
};
