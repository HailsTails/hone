import type {
  SelectionRepository,
  SelectionRepositoryRequest,
} from "../application/ports/upgrade/selection-repository.ts";
import { createAbsolutePath } from "../domain/repository/create-absolute-path.ts";
import type { RepoPath } from "../domain/repository/repo-path-types.ts";
import { createCachedRuleSetFiles } from "../infrastructure/upgrade/version-one-rule-sets/cached-rule-set-files.ts";
import { createRuleSetFiles } from "../infrastructure/upgrade/version-one-rule-sets/rule-set-files.ts";
import { createSelectionRepository } from "../infrastructure/upgrade/version-one-settings/consumer-selection.ts";
import { readSelectionFile } from "../infrastructure/upgrade/version-one-settings/selection-reader.ts";

export const createDiskSelectionRepository = (
  request: SelectionRepositoryRequest & { readonly selectionFile: RepoPath },
): SelectionRepository => {
  const filePath = createAbsolutePath({ root: request.repoRoot, file: request.selectionFile });
  return createSelectionRepository({
    ...request,
    filePath,
    selectionFile: () => readSelectionFile({ fileText: request.fileText, path: filePath }),
    ruleSetFiles: createCachedRuleSetFiles({ ruleSetFiles: createRuleSetFiles(request) }),
  });
};
