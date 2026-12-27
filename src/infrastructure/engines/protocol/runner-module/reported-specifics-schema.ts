import { z } from "zod";

const text = z.string().min(1);
const reportedText = text.exactOptional();
export const reportedSpecificsSchema = z
  .strictObject({
    "outside-party": z
      .union([text, z.strictObject({ dependency: text }).readonly()])
      .exactOptional(),
    "target-type": reportedText,
    "flagged-name": reportedText,
    pattern: reportedText,
    "referenced-from": reportedText,
  })
  .readonly();
