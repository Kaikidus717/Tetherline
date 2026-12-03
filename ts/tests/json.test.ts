import { describe, expect, it } from "vitest";
import { PublicKey } from "@solana/web3.js";

import { jsonStringifySafe, toJsonSafe } from "../src/json.js";

describe("JSON-safe conversion", () => {
  it("converts bigint and PublicKey recursively", () => {
    const key = new PublicKey(new Uint8Array(32).fill(7));
    expect(
      toJsonSafe({
        a: 1n,
        key,
        nested: { b: 2n },
        arr: [3n, "x"],
      }),
    ).toEqual({
      a: "1",
      key: key.toBase58(),
      nested: { b: "2" },
      arr: ["3", "x"],
    });
    expect(jsonStringifySafe({ n: 4n })).toBe('{"n":"4"}');
  });
});
