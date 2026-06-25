export const GHOST_START_MARKER = "˛";
export const GHOST_END_MARKER = "¸";

export type CipherErrorCode =
  | "INVALID_CHARACTER"
  | "INVALID_LINE_LENGTH"
  | "INVALID_LINE_COUNT"
  | "INVALID_VALUE"
  | "BROKEN_FRAME";

export interface CipherIssue {
  code: CipherErrorCode;
  message: string;
  line?: number;
  character?: string;
  index?: number;
}

export interface CipherWarning {
  code:
    | "NORMALIZED_INPUT"
    | "REMOVED_CHARACTERS"
    | "TRAILING_NEWLINE_IGNORED"
    | "NO_GHOST_SIGNAL";
  message: string;
}

export interface RevealBlock {
  trits: number[];
  value: number;
  label: string;
}

export interface EncodeResult {
  ok: boolean;
  ghost: string;
  framedGhost: string;
  normalizedInput: string;
  blocks: RevealBlock[];
  errors: CipherIssue[];
  warnings: CipherWarning[];
}

export interface DecodeResult {
  ok: boolean;
  text: string;
  normalizedGhost: string;
  blocks: RevealBlock[];
  errors: CipherIssue[];
  warnings: CipherWarning[];
  signalsDecoded: number;
}

interface ParsedGhost {
  lines: string[];
  normalizedGhost: string;
  errors: CipherIssue[];
  warnings: CipherWarning[];
}

const ORDINARY_SPACES_ONLY = /^ *$/;
const RAW_GHOST_ONLY = /^[ \r\n]+$/;

export function toBase3Padded(value: number, width: number): number[] {
  if (!Number.isInteger(value) || value < 0 || value >= 3 ** width) {
    throw new RangeError(`Value ${value} does not fit in ${width} base-3 digits.`);
  }

  return value.toString(3).padStart(width, "0").split("").map(Number);
}

export function fromBase3(trits: number[]): number {
  if (trits.some((trit) => !Number.isInteger(trit) || trit < 0 || trit > 2)) {
    throw new RangeError("Base-3 digits must be integers from 0 to 2.");
  }

  return trits.reduce((value, trit) => value * 3 + trit, 0);
}

function printableCharacter(character: string): string {
  if (character === " ") return "space";
  if (character === "\n") return "line break";
  if (character === "\t") return "tab";
  return character;
}

export function wrapGhostPayload(payload: string): string {
  const normalizedPayload = payload.replace(/\r\n?/g, "\n");
  return `${GHOST_START_MARKER}\n${normalizedPayload}\n${GHOST_END_MARKER}`;
}

export function encodeG3(text: string, shift: number): EncodeResult {
  const effectiveShift = normalizeShift(shift);
  const lowered = text.toLowerCase();
  const errors: CipherIssue[] = [];
  const warnings: CipherWarning[] = [];
  const collapsed = lowered.replace(/\s+/g, " ");
  const normalizedInput = collapsed.replace(/[^a-z ]/g, "");

  if (collapsed !== text) {
    warnings.push({
      code: "NORMALIZED_INPUT",
      message: "Lowercased the message and converted repeated whitespace to single spaces.",
    });
  }
  if (normalizedInput !== collapsed) {
    warnings.push({
      code: "REMOVED_CHARACTERS",
      message: "Cleaned unsupported characters before encoding.",
    });
  }

  const blocks = Array.from(normalizedInput).map((character): RevealBlock => {
    const value = character === " " ? 0 : character.charCodeAt(0) - 96;
    const shiftedValue = value === 0 ? 0 : ((value - 1 + effectiveShift) % 26) + 1;
    return {
      trits: toBase3Padded(shiftedValue, 3),
      value: shiftedValue,
      label: printableCharacter(character),
    };
  });

  const ghost = blocks
    .flatMap((block) => block.trits)
    .map((trit) => " ".repeat(trit))
    .join("\n");

  return {
    ok: true,
    ghost,
    framedGhost: wrapGhostPayload(ghost),
    normalizedInput,
    blocks,
    errors,
    warnings,
  };
}

function parseGhost(ghost: string): ParsedGhost {
  const normalizedGhost = ghost.replace(/\r\n?/g, "\n");
  if (normalizedGhost === "") {
    return { lines: [], normalizedGhost, errors: [], warnings: [] };
  }

  let lines = normalizedGhost.split("\n");
  const warnings: CipherWarning[] = [];

  if (lines.length % 3 !== 0 && lines.at(-1) === "" && (lines.length - 1) % 3 === 0) {
    lines = lines.slice(0, -1);
    warnings.push({
      code: "TRAILING_NEWLINE_IGNORED",
      message: "One extra trailing line was safely ignored.",
    });
  }

  const errors: CipherIssue[] = [];
  lines.forEach((line, index) => {
    if (!ORDINARY_SPACES_ONLY.test(line)) {
      errors.push({
        code: "INVALID_CHARACTER",
        message: `Line ${index + 1} contains something other than ordinary spaces.`,
        line: index + 1,
      });
    } else if (line.length > 2) {
      errors.push({
        code: "INVALID_LINE_LENGTH",
        message: `Line ${index + 1} contains too many spaces.`,
        line: index + 1,
      });
    }
  });

  if (lines.length % 3 !== 0) {
    errors.push({
      code: "INVALID_LINE_COUNT",
      message: "The hidden line count is incomplete.",
    });
  }

  return { lines, normalizedGhost, errors, warnings };
}

function linesToBlocks(lines: string[]): RevealBlock[] {
  const blocks: RevealBlock[] = [];
  for (let index = 0; index < lines.length; index += 3) {
    const trits = lines.slice(index, index + 3).map((line) => line.length);
    const value = fromBase3(trits);
    blocks.push({ trits, value, label: value.toString() });
  }
  return blocks;
}

export function decodeG3(ghost: string, shift: number): DecodeResult {
  const parsed = parseGhost(ghost);
  if (parsed.errors.length > 0) {
    return {
      ok: false,
      text: "",
      normalizedGhost: parsed.normalizedGhost,
      blocks: [],
      errors: parsed.errors,
      warnings: parsed.warnings,
      signalsDecoded: 0,
    };
  }

  const effectiveShift = normalizeShift(shift);
  const blocks = linesToBlocks(parsed.lines);
  const errors: CipherIssue[] = [];
  const characters = blocks.map((block, index) => {
    if (block.value === 0) {
      block.label = "space";
      return " ";
    }
    if (block.value > 26) {
      errors.push({
        code: "INVALID_VALUE",
        message: `Block ${index + 1} does not map to a G3 letter.`,
        index,
      });
      return "";
    }
    const decodedValue = ((block.value - 1 - effectiveShift + 26) % 26) + 1;
    const character = String.fromCharCode(96 + decodedValue);
    block.label = character;
    return character;
  });

  return {
    ok: errors.length === 0,
    text: errors.length === 0 ? characters.join("") : "",
    normalizedGhost: parsed.normalizedGhost,
    blocks,
    errors,
    warnings: parsed.warnings,
    signalsDecoded: errors.length === 0 && ghost.length > 0 ? 1 : 0,
  };
}

function brokenFrameResult(normalizedInput: string): DecodeResult {
  return {
    ok: false,
    text: "",
    normalizedGhost: normalizedInput,
    blocks: [],
    errors: [
      {
        code: "BROKEN_FRAME",
        message: "A ghost frame is missing its start or end marker.",
      },
    ],
    warnings: [],
    signalsDecoded: 0,
  };
}

export function hasGhostFrame(input: string): boolean {
  const normalized = input.replace(/\r\n?/g, "\n");
  const startIndex = normalized.indexOf(`${GHOST_START_MARKER}\n`);
  return startIndex !== -1 && normalized.indexOf(`\n${GHOST_END_MARKER}`, startIndex + 2) !== -1;
}

export function isProbablyRawGhost(input: string): boolean {
  return input.length > 0 && RAW_GHOST_ONLY.test(input);
}

export function decodeMixedGhostText(input: string, shift: number): DecodeResult {
  const normalizedInput = input.replace(/\r\n?/g, "\n");
  const containsMarker = normalizedInput.includes(GHOST_START_MARKER) || normalizedInput.includes(GHOST_END_MARKER);

  if (!containsMarker) {
    if (isProbablyRawGhost(normalizedInput)) {
      return decodeG3(normalizedInput, shift);
    }

    return {
      ok: true,
      text: normalizedInput,
      normalizedGhost: normalizedInput,
      blocks: [],
      errors: [],
      warnings: [
        {
          code: "NO_GHOST_SIGNAL",
          message: "No ghost signal found. Text left unchanged.",
        },
      ],
      signalsDecoded: 0,
    };
  }

  let cursor = 0;
  let decodedText = "";
  let signalsDecoded = 0;
  const blocks: RevealBlock[] = [];
  const warnings: CipherWarning[] = [];

  while (cursor < normalizedInput.length) {
    const startIndex = normalizedInput.indexOf(GHOST_START_MARKER, cursor);
    const strayEndIndex = normalizedInput.indexOf(GHOST_END_MARKER, cursor);

    if (startIndex === -1) {
      if (strayEndIndex !== -1) return brokenFrameResult(normalizedInput);
      decodedText += normalizedInput.slice(cursor);
      break;
    }

    if (strayEndIndex !== -1 && strayEndIndex < startIndex) {
      return brokenFrameResult(normalizedInput);
    }

    if (normalizedInput[startIndex + GHOST_START_MARKER.length] !== "\n") {
      return brokenFrameResult(normalizedInput);
    }

    const payloadStart = startIndex + GHOST_START_MARKER.length + 1;
    const endDelimiterIndex = normalizedInput.indexOf(`\n${GHOST_END_MARKER}`, payloadStart);
    if (endDelimiterIndex === -1) return brokenFrameResult(normalizedInput);

    const payload = normalizedInput.slice(payloadStart, endDelimiterIndex);
    const decoded = decodeG3(payload, shift);
    if (!decoded.ok) {
      return {
        ...decoded,
        normalizedGhost: normalizedInput,
        signalsDecoded: 0,
      };
    }

    decodedText += normalizedInput.slice(cursor, startIndex);
    decodedText += decoded.text;
    blocks.push(...decoded.blocks);
    warnings.push(...decoded.warnings);
    signalsDecoded += 1;
    cursor = endDelimiterIndex + GHOST_END_MARKER.length + 1;
  }

  return {
    ok: true,
    text: decodedText,
    normalizedGhost: normalizedInput,
    blocks,
    errors: [],
    warnings,
    signalsDecoded,
  };
}

export function humaniseGhostError(error: CipherIssue): string {
  switch (error.code) {
    case "INVALID_CHARACTER":
      return "This ghost signal looks damaged. It contains something other than ordinary spaces.";
    case "INVALID_LINE_LENGTH":
      return "This ghost signal looks damaged. One of the hidden lines has too many spaces.";
    case "INVALID_LINE_COUNT":
      return "This ghost signal looks incomplete. Some hidden lines may be missing.";
    case "INVALID_VALUE":
      return "This ghost signal contains a pattern that does not map to a letter.";
    case "BROKEN_FRAME":
      return `This ghost frame is incomplete. Check for both ${GHOST_START_MARKER} and ${GHOST_END_MARKER}.`;
  }
}

export function revealGhost(ghost: string): string {
  const parsed = parseGhost(ghost);
  if (parsed.errors.length > 0) return "";
  return linesToBlocks(parsed.lines).map((block) => `[${block.trits.join(",")}]`).join(" ");
}

export function hashPassphrase(passphrase: string): number {
  return Array.from(passphrase).reduce((sum, character) => sum + character.codePointAt(0)!, 0) % 26;
}

export function normalizeShift(shift: number): number {
  if (!Number.isFinite(shift)) return 0;
  return ((Math.trunc(shift) % 26) + 26) % 26;
}

export function ghostStats(ghost: string): { lines: number; spaces: number } {
  const normalized = ghost.replace(/\r\n?/g, "\n");
  return {
    lines: normalized === "" ? 0 : normalized.split("\n").length,
    spaces: Array.from(normalized).filter((character) => character === " ").length,
  };
}
