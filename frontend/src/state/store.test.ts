import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { determineActiveZone } from "./store";
import type { ZoneStateOut } from "../api/types";

// Feature: zone-progression-v2, Property 13: Active Zone Scene Selection
// Validates: Requirements 6.2

const zoneStatusArb = fc.constantFrom("locked" as const, "active" as const, "complete" as const);

const zoneStateArb: fc.Arbitrary<ZoneStateOut> = fc.record({
  zone: fc.integer({ min: 1, max: 10 }),
  name: fc.string({ minLength: 1, maxLength: 20 }),
  status: zoneStatusArb,
  quest_count: fc.integer({ min: 0, max: 20 }),
});

describe("Property 13: Active Zone Scene Selection", () => {
  it("returns the highest-numbered active zone when at least one zone is active", () => {
    fc.assert(
      fc.property(
        fc.array(zoneStateArb, { minLength: 1, maxLength: 10 }).filter(
          (zones) => zones.some((z) => z.status === "active")
        ),
        (zones) => {
          const result = determineActiveZone(zones);
          const activeZones = zones.filter((z) => z.status === "active");
          const expectedMax = Math.max(...activeZones.map((z) => z.zone));
          expect(result).toBe(expectedMax);
        }
      ),
      { numRuns: 100 }
    );
  });

  it("returns the highest-numbered complete zone when no zone is active but some are complete", () => {
    fc.assert(
      fc.property(
        fc.array(zoneStateArb, { minLength: 1, maxLength: 10 }).filter(
          (zones) =>
            zones.every((z) => z.status !== "active") &&
            zones.some((z) => z.status === "complete")
        ),
        (zones) => {
          const result = determineActiveZone(zones);
          const completeZones = zones.filter((z) => z.status === "complete");
          const expectedMax = Math.max(...completeZones.map((z) => z.zone));
          expect(result).toBe(expectedMax);
        }
      ),
      { numRuns: 100 }
    );
  });

  it("returns 1 when the zones array is empty", () => {
    const result = determineActiveZone([]);
    expect(result).toBe(1);
  });
});
