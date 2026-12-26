const PATTERN_CHARACTERS = /[.*+?^${}()|[\]\\]/g;

export const escapePatternText = (text: string): string => text.replace(PATTERN_CHARACTERS, "\\$&");
