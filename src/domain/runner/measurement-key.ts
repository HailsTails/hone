import type { CheckMeasurement } from "./check-observations.ts";

export const mapPairToKey = ({ check, file }: CheckMeasurement): string => `${check}:${file}`;
