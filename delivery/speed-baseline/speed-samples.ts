export type SpeedSide = "baseline" | "head";

export const SPEED_MEASURES = ["coldCpu", "coldWall", "warmCpu", "warmWall"] as const;

export type SpeedMeasure = (typeof SPEED_MEASURES)[number];

export type CheckTime = { readonly cpuMicroseconds: number; readonly wallMilliseconds: number };

export type SampleTimes = { readonly cold: CheckTime; readonly warm: CheckTime };

export type PairTimes = Readonly<Record<SpeedSide, SampleTimes>>;

export type PairTimesList = readonly [...PairTimes[], PairTimes];
