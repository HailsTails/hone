import type { PushRefusal } from "../repository/push-refusal.ts";
import type { UnconvertedText } from "./unconverted-text.ts";
import type { UnheldTrackedName } from "./unheld-tracked-name.ts";

export type GitFailedDetail = UnconvertedText | PushRefusal | UnheldTrackedName;
