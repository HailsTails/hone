import type { Result } from "../result.ts";
import { everyOk } from "./every-ok.ts";

export const everyOkKeyed = <Key extends string, Entry, Resolved, Failure>(request: {
  readonly entries: Readonly<Record<Key, Entry>>;
  readonly resolve: (entry: Entry) => Result<Resolved, Failure>;
}): Result<Readonly<Record<Key, Resolved>>, Failure> => {
  const resolved = everyOk({
    entries: Object.entries<Entry>(request.entries),
    resolve: ([key, entry]): Result<readonly [string, Resolved], Failure> => {
      const resolvedEntry = request.resolve(entry);
      return resolvedEntry.outcome === "failed"
        ? resolvedEntry
        : { outcome: "ok", value: [key, resolvedEntry.value] };
    },
  });
  return resolved.outcome === "failed"
    ? resolved
    : { outcome: "ok", value: { ...request.entries, ...Object.fromEntries(resolved.value) } };
};
