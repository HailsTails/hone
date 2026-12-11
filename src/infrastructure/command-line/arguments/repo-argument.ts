import { HELP_FLAGS, REPO_OPTION } from "./command-line.ts";

export const CURRENT_FOLDER = ".";

export const repoArgumentOf = (request: {
  readonly arguments: readonly string[];
}): string | undefined => {
  const option = request.arguments.indexOf(REPO_OPTION.name);
  if (option !== -1) {
    return request.arguments[option + 1];
  }
  return request.arguments.some((word) => HELP_FLAGS.includes(word)) ? undefined : CURRENT_FOLDER;
};
