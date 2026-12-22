import { describe, expect, it } from "vitest";

import {
  hashPin,
} from "@/lib/auth/pin";
describe("organizer PIN hashing", () => {
  it("uses a fresh salt for each PIN hash", async () => {
    const first = await hashPin("2468");
    const second = await hashPin("2468");

    expect(first).not.toBe(second);
  });
});
