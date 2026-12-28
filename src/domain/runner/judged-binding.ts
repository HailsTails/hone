import type { RepoPath } from "../repository/repo-path-types.ts";
import type { CheckBinding } from "./check-binding.ts";

export type JudgedBinding = {
  readonly binding: CheckBinding;
  readonly files: readonly RepoPath[];
};

export const mapJudgedToBindings = (request: {
  readonly judged: readonly JudgedBinding[];
}): readonly CheckBinding[] => request.judged.map(({ binding }) => binding);

export const mapJudgedToFiles = (request: {
  readonly judged: readonly JudgedBinding[];
}): readonly RepoPath[] => [...new Set(request.judged.flatMap(({ files }) => files))];
