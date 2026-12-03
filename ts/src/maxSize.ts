export interface SizeSample<T> {
  size: bigint;
  accepted: boolean;
  result: T;
}

export interface LargestSafeSizeLadderResult<T> {
  /** Largest sampled size that passed. Label it "largest size tested" in UI. */
  largestSizeTested: bigint | null;
  samples: SizeSample<T>[];
}

/**
 * Sample a ladder of sizes by simulation and report the largest passing sample.
 *
 * This deliberately does NOT binary search: reducing/flipping can break
 * monotonicity, so every sample is tested and the largest passing one wins.
 */
export async function findLargestSafeSize<T>(params: {
  sizes: readonly bigint[];
  simulate: (size: bigint) => Promise<T>;
  isAccepted?: (result: T) => boolean;
}): Promise<LargestSafeSizeLadderResult<T>> {
  const isAccepted =
    params.isAccepted ?? ((result: T) => (result as { accepted?: boolean }).accepted === true);
  const sizes = [...params.sizes].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const samples: SizeSample<T>[] = [];
  let largestSizeTested: bigint | null = null;

  for (const size of sizes) {
    const result = await params.simulate(size);
    const accepted = isAccepted(result);
    samples.push({ size, accepted, result });
    if (accepted && (largestSizeTested === null || size > largestSizeTested)) {
      largestSizeTested = size;
    }
  }

  return { largestSizeTested, samples };
}
