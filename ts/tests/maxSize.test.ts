import { describe, expect, it } from "vitest";

import { findLargestSafeSize } from "../src/maxSize.js";

describe("findLargestSafeSize", () => {
  it("tests every sample and reports the largest passing one", async () => {
    const result = await findLargestSafeSize({
      sizes: [10n, 1n, 5n, 2n],
      simulate: async (size) => ({ size, accepted: size <= 5n }),
      isAccepted: (sample) => sample.accepted,
    });
    expect(result.samples.map((sample) => sample.size)).toEqual([1n, 2n, 5n, 10n]);
    expect(result.largestSizeTested).toBe(5n);
  });

  it("does not assume monotonicity", async () => {
    const acceptedSizes = new Set([1n, 2n, 5n, 20n]);
    const result = await findLargestSafeSize({
      sizes: [1n, 2n, 5n, 10n, 20n],
      simulate: async (size) => ({ size, accepted: acceptedSizes.has(size) }),
      isAccepted: (sample) => sample.accepted,
    });
    expect(result.samples).toHaveLength(5);
    expect(result.largestSizeTested).toBe(20n);
    expect(result.samples.find((sample) => sample.size === 10n)?.accepted).toBe(false);
  });

  it("returns null when nothing passes", async () => {
    const result = await findLargestSafeSize({
      sizes: [1n, 2n],
      simulate: async (size) => ({ size, accepted: false }),
    });
    expect(result.largestSizeTested).toBeNull();
  });
});
