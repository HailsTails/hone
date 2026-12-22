import type { PushRefusal } from "../repository/push-refusal.ts";
import type { UnconvertedText } from "./unconverted-text.ts";

export type GitFailedDetail = UnconvertedText | PushRefusal;
