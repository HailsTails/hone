export const PATH_SEPARATOR = /[\\/]/;

export const TRAILING_SEPARATORS = /\/+$/;

export const mapPathToForwardSlashes = (path: string): string => path.replaceAll("\\", "/");
