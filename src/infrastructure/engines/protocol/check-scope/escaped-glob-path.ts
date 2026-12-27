const GLOB_SPECIAL_CHARACTERS = /[\\*?[\]{}()!+@#]/g;

export const escapedGlobPath = (request: { readonly path: string }): string =>
  request.path.replace(GLOB_SPECIAL_CHARACTERS, (character) => `\\${character}`);
