import type { Result } from "../result.ts";
import { everyOk } from "./every-ok.ts";

export const everyOkKeyed = <Key extends string, Entry, Resolved, Failure>(request: {
  readonly entries: Readonly<Record<Key, Entry>>;
  readonly resolve: (entry: Entry) => Result<Resolved, Failure>;
}): Result<Readonly<Record<Key, Resolved>>, Failure> => {
  const resolved = everyOk({
    entries: Object.entries<Entry>(request.entries),
    resolve: ([key, entry]): Result<readonly [string, Resolved], Failure> => {
      const value = request.resolve(entry);
      return value.outcome === "failed" ? value : { outcome: "ok", value: [key, value.value] };
    },
  });
  return resolved.outcome === "failed"
    ? resolved
    : { outcome: "ok", value: { ...request.entries, ...Object.fromEntries(resolved.value) } };
};
