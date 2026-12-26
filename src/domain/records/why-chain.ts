export type Why = {
  readonly why: string;
  readonly because: string;
  readonly evidence: string;
};

export type FiveOf<Value> = readonly [Value, Value, Value, Value, Value];

export type WhyChain = {
  readonly whys: FiveOf<Why>;
  readonly rootCause: string;
  readonly rootEvidence: string;
  readonly readback: string;
  readonly owner: string;
};
