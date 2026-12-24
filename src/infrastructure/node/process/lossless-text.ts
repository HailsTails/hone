type LeadShape = {
  readonly low: number;
  readonly high: number;
  readonly secondLow: number;
  readonly secondHigh: number;
};

const LEAD_SHAPES: readonly LeadShape[] = [
  { low: 0xc2, high: 0xdf, secondLow: 0x80, secondHigh: 0xbf },
  { low: 0xe0, high: 0xe0, secondLow: 0xa0, secondHigh: 0xbf },
  { low: 0xe1, high: 0xec, secondLow: 0x80, secondHigh: 0xbf },
  { low: 0xed, high: 0xed, secondLow: 0x80, secondHigh: 0x9f },
  { low: 0xee, high: 0xef, secondLow: 0x80, secondHigh: 0xbf },
  { low: 0xf0, high: 0xf0, secondLow: 0x90, secondHigh: 0xbf },
  { low: 0xf1, high: 0xf3, secondLow: 0x80, secondHigh: 0xbf },
  { low: 0xf4, high: 0xf4, secondLow: 0x80, secondHigh: 0x8f },
];

const REPLACEMENT = "\uFFFD";

const REPLACEMENT_BYTES: readonly number[] = [0xef, 0xbf, 0xbd];

const ESCAPED_BYTE_BASE = 0xdc00;

const DECODER = new TextDecoder("utf-8", { ignoreBOM: true });

const ENCODER = new TextEncoder();

const readInvalidLength = (request: {
  readonly bytes: Uint8Array;
  readonly offset: number;
}): number => {
  const { bytes, offset } = request;
  const lead = bytes[offset] ?? 0;
  const shape = LEAD_SHAPES.find(({ low, high }) => lead >= low && lead <= high);
  const second = bytes[offset + 1];
  if (shape === undefined || second === undefined) return 1;
  if (second < shape.secondLow || second > shape.secondHigh) return 1;
  const third = bytes[offset + 2] ?? 0;
  return third >= 0x80 && third <= 0xbf ? 3 : 2;
};

const mapReplacementToText = (request: {
  readonly bytes: Uint8Array;
  readonly offset: number;
}): { readonly text: string; readonly offset: number } => {
  const { bytes, offset } = request;
  const replaced = REPLACEMENT_BYTES.every((byte, index) => bytes[offset + index] === byte);
  if (replaced) return { text: REPLACEMENT, offset: offset + REPLACEMENT_BYTES.length };
  const length = readInvalidLength(request);
  return {
    text: String.fromCharCode(
      ...Array.from(bytes.subarray(offset, offset + length), (byte) => ESCAPED_BYTE_BASE + byte),
    ),
    offset: offset + length,
  };
};

export const mapBytesToText = (request: { readonly bytes: Uint8Array }): string => {
  const decoded = DECODER.decode(request.bytes);
  if (!decoded.includes(REPLACEMENT)) return decoded;
  const [first = "", ...rest] = decoded.split(REPLACEMENT);
  return rest.reduce(
    (decodedSoFar, part) => {
      const replaced = mapReplacementToText({ bytes: request.bytes, offset: decodedSoFar.offset });
      return {
        text: `${decodedSoFar.text}${replaced.text}${part}`,
        offset: replaced.offset + ENCODER.encode(part).length,
      };
    },
    { text: first, offset: ENCODER.encode(first).length },
  ).text;
};
