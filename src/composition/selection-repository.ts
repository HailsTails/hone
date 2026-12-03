import type { SelectionRepositoryOf } from "../application/ports/selection/selection-repository.ts";
import { createCachedRuleSetFiles } from "../infrastructure/content-files/rule-sets/cached-rule-set-files.ts";
import { createRuleSetFiles } from "../infrastructure/content-files/rule-sets/rule-set-files.ts";
import { createSelectionRepository } from "../infrastructure/disciplines-file/consumer-selection.ts";
import {
  readSelectionFile,
  selectionFilePathOf,
} from "../infrastructure/disciplines-file/selection-reader.ts";

export const createDiskSelectionRepository: SelectionRepositoryOf = (request) => {
  const filePath = selectionFilePathOf(request);
  return createSelectionRepository({
    ...request,
    filePath,
    selectionFile: () => readSelectionFile({ fileText: request.fileText, path: filePath }),
    ruleSetFiles: createCachedRuleSetFiles({ ruleSetFiles: createRuleSetFiles(request) }),
  });
};
