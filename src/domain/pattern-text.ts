const PATTERN_SYNTAX = /[.*+?^${}()|[\]\\]/g;

export const mapTextToPattern = (text: string): string => text.replace(PATTERN_SYNTAX, "\\$&");
