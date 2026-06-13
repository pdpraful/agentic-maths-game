import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { isWithinInteractRange } from "./interaction";

// Feature: zone-progression-v2, Property 1: Proximity-Based Interaction Gating
// Validates: Requirements 1.1, 4.4

const INTERACT_RADIUS = 80;

describe("Property 1: Proximity-Based Interaction Gating", () => {
  it("interaction triggers iff Euclidean distance <= INTERACT_RADIUS", () => {
    fc.assert(
      fc.property(
        fc.float({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true }),
        fc.float({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true }),
        fc.float({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true }),
        fc.float({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true }),
        (px, py, ox, oy) => {
          const dx = px - ox;
          const dy = py - oy;
          const distance = Math.sqrt(dx * dx + dy * dy);
          const result = isWithinInteractRange(px, py, ox, oy, INTERACT_RADIUS);

          if (distance <= INTERACT_RADIUS) {
            expect(result).toBe(true);
          } else {
            expect(result).toBe(false);
          }
        }
      ),
      { numRuns: 100 }
    );
  });

  it("distance 0 (same position) always triggers interaction", () => {
    fc.assert(
      fc.property(
        fc.float({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true }),
        fc.float({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true }),
        (x, y) => {
          const result = isWithinInteractRange(x, y, x, y, INTERACT_RADIUS);
          expect(result).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });

  it("distance exactly equal to INTERACT_RADIUS triggers interaction (axis-aligned)", () => {
    fc.assert(
      fc.property(
        fc.float({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true }),
        fc.float({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true }),
        fc.constantFrom("left", "right", "up", "down"),
        (ox, oy, direction) => {
          // Place player exactly INTERACT_RADIUS away along an axis (no trig rounding)
          let px = ox;
          let py = oy;
          if (direction === "left") px = ox - INTERACT_RADIUS;
          else if (direction === "right") px = ox + INTERACT_RADIUS;
          else if (direction === "up") py = oy - INTERACT_RADIUS;
          else py = oy + INTERACT_RADIUS;

          const result = isWithinInteractRange(px, py, ox, oy, INTERACT_RADIUS);
          expect(result).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });

  it("distance greater than INTERACT_RADIUS does not trigger interaction", () => {
    fc.assert(
      fc.property(
        fc.float({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true }),
        fc.float({ min: -1000, max: 1000, noNaN: true, noDefaultInfinity: true }),
        fc.float({ min: 0, max: Math.fround(2 * Math.PI), noNaN: true, noDefaultInfinity: true }),
        fc.float({ min: Math.fround(0.001), max: 500, noNaN: true, noDefaultInfinity: true }),
        (ox, oy, angle, extra) => {
          // Place player at INTERACT_RADIUS + extra distance from the object
          const dist = INTERACT_RADIUS + extra;
          const px = ox + dist * Math.cos(angle);
          const py = oy + dist * Math.sin(angle);
          const result = isWithinInteractRange(px, py, ox, oy, INTERACT_RADIUS);
          expect(result).toBe(false);
        }
      ),
      { numRuns: 100 }
    );
  });
});
