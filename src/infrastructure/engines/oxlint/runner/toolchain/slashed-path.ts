export const createSlashedPath = (segments: readonly string[]): string =>
  segments.join("/").replaceAll("\\", "/");
