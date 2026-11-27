import { describe, expect, it } from "vitest";
import {
  averagePd,
  canTakeOnlineExam,
  distanceFromIrisMm,
  healthFlags,
  letterHeightPx,
  pdFromIrisMm,
  prescriptionExpiry,
  scoreAcuity,
  type HealthAnswers,
} from "@/lib/exam-logic";

const healthy: HealthAnswers = {
  age: 35,
  suddenVisionLoss: false,
  eyePain: false,
  flashesOrFloaters: false,
  recentInjury: false,
  doubleVision: false,
  diabetes: false,
  glaucoma: false,
  lastInPersonExamYears: 1,
};

describe("acuity scoring", () => {
  it("returns the smallest line read with at least 60% correct", () => {
    expect(
      scoreAcuity([
        { denominator: 50, shown: 3, correct: 3 },
        { denominator: 30, shown: 3, correct: 2 },
        { denominator: 20, shown: 3, correct: 1 },
      ]),
    ).toBe("20/30");
  });
  it("returns null when no line passes", () => {
    expect(scoreAcuity([{ denominator: 200, shown: 3, correct: 1 }])).toBeNull();
  });
  it("sizes a 20/20 letter at 1 m as about 1.45 mm", () => {
    expect(letterHeightPx(20, 1000, 1)).toBeCloseTo(1.454, 2);
  });
});

describe("pupil distance", () => {
  it("averages readings and rounds to the nearest 0.5 mm", () => {
    expect(averagePd([62.1, 62.4, 62.9])).toBe(62.5);
  });
  it("drops an outlier far from the median", () => {
    expect(averagePd([62, 62.2, 62.4, 70])).toBe(62);
  });
  it("needs at least three valid readings", () => {
    expect(averagePd([62, 63])).toBeNull();
  });
  it("uses the iris as a ruler", () => {
    expect(pdFromIrisMm(117, 23.4)).toBeCloseTo(58.5, 1);
  });
  it("estimates distance from iris size", () => {
    expect(distanceFromIrisMm(11.7, 500)).toBeCloseTo(500, 5);
  });
});

describe("health warning signs", () => {
  it("stops the exam for urgent symptoms", () => {
    const h = { ...healthy, flashesOrFloaters: true };
    expect(healthFlags(h).urgent).toContain("New flashes or floaters");
    expect(canTakeOnlineExam(h)).toBe(false);
  });
  it("blocks patients under 18", () => {
    expect(canTakeOnlineExam({ ...healthy, age: 16 })).toBe(false);
  });
  it("lets a healthy adult continue but flags diabetes for the doctor", () => {
    const h = { ...healthy, diabetes: true };
    expect(canTakeOnlineExam(h)).toBe(true);
    expect(healthFlags(h).review).toContain("Diabetes");
  });
});

describe("prescription expiry", () => {
  it("gives glasses 2 years and contacts 1 year", () => {
    const signed = new Date("2026-01-15T00:00:00Z");
    expect(prescriptionExpiry("glasses", signed).getUTCFullYear()).toBe(2028);
    expect(prescriptionExpiry("contacts", signed).getUTCFullYear()).toBe(2027);
  });
});
