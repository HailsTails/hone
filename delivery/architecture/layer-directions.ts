import {
  EVERY_FORM,
  type ImportAllowance,
  RELATIVE_IMPORT_OF_ANY_FORM,
  VITEST_IMPORT,
} from "./import-allowances.ts";
import type { ImportBoundary } from "./import-confinement.ts";

type LayerName =
  | "domain"
  | "ports"
  | "application"
  | "infrastructure"
  | "operations"
  | "composition"
  | "entry";

const LAYER_NAMES: readonly LayerName[] = [
  "domain",
  "ports",
  "application",
  "infrastructure",
  "operations",
  "composition",
  "entry",
];

const LAYER_FILES: Readonly<Record<LayerName, RegExp>> = {
  domain: /^src\/domain\//,
  ports: /^src\/application\/ports\//,
  application: /^src\/application\/(?!ports\/)/,
  infrastructure: /^src\/infrastructure\//,
  operations: /^src\/operations\//,
  composition: /^src\/composition\//,
  entry: /^src\/[^/]+$/,
};

const PACKAGE_REACHING: ReadonlySet<LayerName> = new Set([
  "infrastructure",
  "composition",
  "entry",
]);

const PACKAGE_IMPORT: ImportAllowance = {
  kind: "specifier",
  specifier: /^(?!vitest$)[^.]/,
  forms: EVERY_FORM,
};

const TEST_FILE = /\.test\.ts$/;

const FILE_OUTSIDE_TESTS = /^(?!.*\.test\.ts$)/;

const createLayerAllowances = (name: LayerName): readonly ImportAllowance[] => [
  RELATIVE_IMPORT_OF_ANY_FORM,
  ...(PACKAGE_REACHING.has(name) ? [PACKAGE_IMPORT] : []),
];

const createLayerBoundaries = (name: LayerName): readonly ImportBoundary[] => [
  {
    name,
    holds: [LAYER_FILES[name]],
    leavesOut: [TEST_FILE],
    allowed: createLayerAllowances(name),
  },
  {
    name: `${name} tests`,
    holds: [LAYER_FILES[name]],
    leavesOut: [FILE_OUTSIDE_TESTS],
    allowed: [...createLayerAllowances(name), VITEST_IMPORT],
  },
];

export const LAYER_BOUNDARIES: readonly ImportBoundary[] = [
  ...LAYER_NAMES.flatMap(createLayerBoundaries),
  {
    name: "unplaced",
    holds: [/^src\//],
    leavesOut: LAYER_NAMES.map((name) => LAYER_FILES[name]),
    allowed: [],
  },
];
