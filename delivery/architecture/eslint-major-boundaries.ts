import { EVERY_FORM } from "./import-allowances.ts";
import type { ImportBoundary } from "./import-confinement.ts";
import { CONSUMER_PROOF, EVERY_FILE } from "./repository-areas.ts";

export const ESLINT_MAJOR_BOUNDARIES: readonly ImportBoundary[] = [
  {
    name: "no ESLint major",
    holds: [EVERY_FILE],
    leavesOut: [CONSUMER_PROOF],
    allowed: [{ kind: "specifier", specifier: /^(?!eslint(?:-9)?(?:\/|$))/, forms: EVERY_FORM }],
  },
];
