import { createRunnerFolderSegments } from "../../../../node/modules/install-layout.ts";

const DISABLE_INSPECTION_SEGMENTS = ["toolchain", "disable-inspection.json"] as const;

export const createDisableInspectionSegments = (request: {
  readonly installRoot: string;
}): readonly string[] => [
  ...createRunnerFolderSegments({ installRoot: request.installRoot, mechanism: "oxlint" }),
  ...DISABLE_INSPECTION_SEGMENTS,
];
