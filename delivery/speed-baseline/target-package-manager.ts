import type { Result } from "../../src/domain/result.ts";

export type TargetPackageManager = "pnpm" | "bun";

type UnsupportedLockfile = "package-lock.json" | "npm-shrinkwrap.json" | "yarn.lock";

export type TargetPackageManagerFailure =
  | { readonly kind: "lockfile-unsupported"; readonly lockfile: UnsupportedLockfile }
  | { readonly kind: "lockfile-missing" };

const TARGET_LOCKFILES = [
  { lockfile: "pnpm-lock.yaml", manager: "pnpm" },
  { lockfile: "bun.lock", manager: "bun" },
  { lockfile: "bun.lockb", manager: "bun" },
] as const satisfies readonly {
  readonly lockfile: string;
  readonly manager: TargetPackageManager;
}[];

type TargetLockfile = (typeof TARGET_LOCKFILES)[number]["lockfile"];

const UNSUPPORTED_LOCKFILES: readonly UnsupportedLockfile[] = [
  "package-lock.json",
  "npm-shrinkwrap.json",
  "yarn.lock",
];

export const SUPPORTED_LOCKFILES: readonly TargetLockfile[] = TARGET_LOCKFILES.map(
  (entry) => entry.lockfile,
);

export const mapFilesToTargetPackageManager = (request: {
  readonly files: readonly string[];
}): Result<TargetPackageManager, TargetPackageManagerFailure> => {
  const target = TARGET_LOCKFILES.find((entry) => request.files.includes(entry.lockfile));
  if (target !== undefined) return { outcome: "ok", value: target.manager };
  const unsupported = UNSUPPORTED_LOCKFILES.find((candidate) => request.files.includes(candidate));
  return unsupported === undefined
    ? { outcome: "failed", error: { kind: "lockfile-missing" } }
    : { outcome: "failed", error: { kind: "lockfile-unsupported", lockfile: unsupported } };
};
