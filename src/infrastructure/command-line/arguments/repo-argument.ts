import { REPO_OPTION } from "./command-line.ts";

export const CURRENT_FOLDER = ".";

export const readRepoArgument = (request: {
  readonly arguments: readonly string[];
}): string | undefined => {
  const option = request.arguments.indexOf(REPO_OPTION.name);
  return option === -1 ? CURRENT_FOLDER : request.arguments[option + 1];
};
