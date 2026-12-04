import { z } from "zod";

import { SPECIFICS } from "../../../../domain/language-layer/specifics.ts";

export const reportedSpecificsSchema = z
  .partialRecord(z.enum(SPECIFICS), z.string().min(1))
  .readonly();
