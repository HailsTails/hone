import type {
  ExceptionRepository,
  FoundTreeExceptions,
} from "../../ports/records/exception-repository.ts";

type EntriesReach = Pick<ExceptionRepository, "read">;

export const createFoundTreeExceptions = (request: {
  readonly repository: EntriesReach;
}): Pick<ExceptionRepository, "read"> & FoundTreeExceptions => ({
  read: request.repository.read,
  readAt: () => {
    const read = request.repository.read();
    return read.outcome === "ok"
      ? { outcome: "ok", value: read.value.map(({ entry }) => entry) }
      : {
          outcome: "failed",
          error: {
            kind: "found-tree-records-unreadable",
            failure: read.error,
          },
        };
  },
});
