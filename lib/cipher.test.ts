import { describe, expect, it } from "vitest";
import {
  GHOST_END_MARKER,
  GHOST_START_MARKER,
  decodeG3,
  decodeMixedGhostText,
  encodeG3,
  hasGhostFrame,
  humaniseGhostError,
  isProbablyRawGhost,
  revealGhost,
  wrapGhostPayload,
} from "./cipher";

describe("G3 encoding", () => {
  it.each([
    ["a", "[0,0,1]"],
    ["z", "[2,2,2]"],
    [" ", "[0,0,0]"],
    ["hi", "[0,2,2] [1,0,0]"],
  ])("reveals %j as %s", (text, expected) => {
    const encoded = encodeG3(text, 0);
    expect(encoded.ok).toBe(true);
    expect(revealGhost(encoded.ghost)).toBe(expected);
  });

  it("wraps hello with the new visible frame", () => {
    const encoded = encodeG3("hello", 0);
    expect(encoded.framedGhost).toBe(wrapGhostPayload(encoded.ghost));
    expect(encoded.framedGhost.startsWith(`${GHOST_START_MARKER}\n`)).toBe(true);
    expect(encoded.framedGhost.endsWith(`\n${GHOST_END_MARKER}`)).toBe(true);
    expect(hasGhostFrame(encoded.framedGhost)).toBe(true);
  });

  it("always lowercases and gently removes unsupported input", () => {
    const encoded = encodeG3("Hello,   ghost!", 0);
    expect(encoded.normalizedInput).toBe("hello ghost");
    expect(encoded.warnings.map((warning) => warning.code)).toEqual([
      "NORMALIZED_INPUT",
      "REMOVED_CHARACTERS",
    ]);
  });
});

describe("mixed ghost decoding", () => {
  it("decodes framed output", () => {
    const encoded = encodeG3("hello", 0);
    expect(decodeMixedGhostText(encoded.framedGhost, 0).text).toBe("hello");
  });

  it("preserves visible text around a ghost frame", () => {
    const encoded = encodeG3("hello", 0);
    const mixed = `day ${encoded.framedGhost} day`;
    expect(decodeMixedGhostText(mixed, 0).text).toBe("day hello day");
  });

  it("leaves ordinary text unchanged without an error", () => {
    const decoded = decodeMixedGhostText("day", 0);
    expect(decoded.ok).toBe(true);
    expect(decoded.text).toBe("day");
    expect(decoded.errors).toHaveLength(0);
    expect(decoded.warnings[0]?.message).toBe("No ghost signal found. Text left unchanged.");
  });

  it("decodes multiple framed blocks", () => {
    const hello = encodeG3("hello", 0).framedGhost;
    const ghost = encodeG3("ghost", 0).framedGhost;
    const decoded = decodeMixedGhostText(`one ${hello} two ${ghost} three`, 0);
    expect(decoded.text).toBe("one hello two ghost three");
    expect(decoded.signalsDecoded).toBe(2);
  });

  it("returns one simple error for a broken frame", () => {
    const broken = `${GHOST_START_MARKER}\n \n  `;
    const decoded = decodeMixedGhostText(broken, 0);
    expect(decoded.ok).toBe(false);
    expect(decoded.errors).toHaveLength(1);
    expect(humaniseGhostError(decoded.errors[0])).toContain("ghost frame is incomplete");
  });

  it("decodes raw ghost for backwards compatibility", () => {
    const raw = encodeG3("backwards", 0).ghost;
    expect(isProbablyRawGhost(raw)).toBe(true);
    expect(decodeMixedGhostText(raw, 0).text).toBe("backwards");
  });

  it("round-trips a framed shifted message with the same shift", () => {
    const encoded = encodeG3("shifted signal", 7);
    expect(decodeMixedGhostText(encoded.framedGhost, 7).text).toBe("shifted signal");
  });

  it("preserves a meaningful trailing empty trit inside the frame", () => {
    const encoded = encodeG3("o", 0);
    expect(encoded.ghost.endsWith("\n")).toBe(true);
    expect(decodeMixedGhostText(encoded.framedGhost, 0).text).toBe("o");
    expect(decodeG3(encoded.ghost, 0).text).toBe("o");
  });
});
