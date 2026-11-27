// Pure, testable rules for the at-home eye exam. Values here are clinical constants.

export const IRIS_DIAMETER_MM = 11.7; // average human iris, stable across adults
export const CARD_WIDTH_MM = 85.6; // ISO/IEC 7810 ID-1 (credit card)
export const ACUITY_LINES = [200, 100, 70, 50, 40, 30, 25, 20, 15] as const;
export const SLOAN_LETTERS = ["C", "D", "H", "K", "N", "O", "R", "S", "V", "Z"] as const;
export const CONTRAST_STEPS = [100, 50, 25, 12.5, 6, 3, 1.5] as const;
export const NEAR_SIZES = [24, 18, 14, 12, 10, 8, 6, 5] as const; // N-point print sizes

/** Screen pixels per millimetre from the on-screen width that matched a real card. */
export function pxPerMm(cardWidthPx: number): number {
  return cardWidthPx / CARD_WIDTH_MM;
}

/** Approximate webcam focal length in pixels (typical ~60° horizontal field of view). */
export function estimateFocalPx(videoWidthPx: number): number {
  return videoWidthPx / 2 / Math.tan((30 * Math.PI) / 180);
}

/** Camera-to-face distance in mm from the iris diameter seen in the video. */
export function distanceFromIrisMm(irisDiameterPx: number, focalPx: number): number {
  if (irisDiameterPx <= 0) return 0;
  return (focalPx * IRIS_DIAMETER_MM) / irisDiameterPx;
}

/** Pupil distance in mm, using the iris itself as the ruler. */
export function pdFromIrisMm(pupilGapPx: number, irisDiameterPx: number): number {
  if (irisDiameterPx <= 0) return 0;
  return (pupilGapPx * IRIS_DIAMETER_MM) / irisDiameterPx;
}

/**
 * On-screen height (px) of a Snellen letter for 20/denominator at a viewing distance.
 * A 20/20 letter subtends 5 arcminutes.
 */
export function letterHeightPx(denominator: number, distanceMm: number, pixelsPerMm: number): number {
  const fiveArcMin = (5 / 60) * (Math.PI / 180);
  const mm = distanceMm * Math.tan(fiveArcMin) * (denominator / 20);
  return mm * pixelsPerMm;
}

export interface AcuityLineResult {
  denominator: number;
  shown: number;
  correct: number;
}

/** A line passes when at least 60% of its letters were read correctly. */
export function linePassed(line: AcuityLineResult): boolean {
  return line.shown > 0 && line.correct >= Math.ceil(line.shown * 0.6);
}

/** Smallest passed line, as "20/X"; null when even the largest line failed. */
export function scoreAcuity(lines: AcuityLineResult[]): string | null {
  const passed = lines.filter(linePassed).map((l) => l.denominator);
  if (passed.length === 0) return null;
  return `20/${Math.min(...passed)}`;
}

/** Average PD readings: needs 3+, drops readings over 1.5 mm from the median, rounds to 0.5 mm. */
export function averagePd(readings: number[]): number | null {
  const valid = readings.filter((r) => Number.isFinite(r) && r >= 40 && r <= 80);
  if (valid.length < 3) return null;
  const sorted = [...valid].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 0 ? ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2 : (sorted[mid] ?? 0);
  const kept = valid.filter((r) => Math.abs(r - median) <= 1.5);
  if (kept.length < 3) return null;
  const mean = kept.reduce((a, b) => a + b, 0) / kept.length;
  return Math.round(mean * 2) / 2;
}

export interface HealthAnswers {
  age: number;
  suddenVisionLoss: boolean;
  eyePain: boolean;
  flashesOrFloaters: boolean;
  recentInjury: boolean;
  doubleVision: boolean;
  diabetes: boolean;
  glaucoma: boolean;
  lastInPersonExamYears: number;
}

export interface HealthFlags {
  /** Stop the online exam and advise urgent in-person care. */
  urgent: string[];
  /** Exam may continue, but the doctor sees these and may refer. */
  review: string[];
}

export function healthFlags(h: HealthAnswers): HealthFlags {
  const urgent: string[] = [];
  const review: string[] = [];
  if (h.suddenVisionLoss) urgent.push("Sudden vision loss");
  if (h.eyePain) urgent.push("Eye pain");
  if (h.flashesOrFloaters) urgent.push("New flashes or floaters");
  if (h.recentInjury) urgent.push("Recent eye injury");
  if (h.doubleVision) urgent.push("Double vision");
  if (h.age < 18) review.push("Under 18");
  if (h.age > 65) review.push("Over 65");
  if (h.diabetes) review.push("Diabetes");
  if (h.glaucoma) review.push("Glaucoma");
  if (h.lastInPersonExamYears >= 2) review.push("No in-person eye health exam in 2+ years");
  return { urgent, review };
}

/** Patients under 18 cannot use the online exam. */
export function canTakeOnlineExam(h: HealthAnswers): boolean {
  return h.age >= 18 && healthFlags(h).urgent.length === 0;
}

/** Glasses prescriptions last 2 years, contacts 1 year. */
export function prescriptionExpiry(kind: "glasses" | "contacts", signedAt: Date): Date {
  const d = new Date(signedAt);
  d.setFullYear(d.getFullYear() + (kind === "glasses" ? 2 : 1));
  return d;
}
