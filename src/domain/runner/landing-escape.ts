import type { RepoPath } from "../repository/repo-path-types.ts";
import type { BoundCheckMeasurement } from "./check-observations.ts";

export type LandingPair = BoundCheckMeasurement & { readonly landingFile: RepoPath };

export type LandingEscape = BoundCheckMeasurement & { readonly landing: "file-wide" | "unread" };
