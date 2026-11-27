import { describe, expect, it } from "vitest";
import { canAskAboutExam, examQuestionSchema } from "@/lib/exam-questions";

const reviewed = { patient_id: "patient-1", status: "approved", reviewed_at: "2026-11-27T00:00:00Z", reviewer_id: "doctor-1" };
const input = { examId: "11111111-1111-4111-8111-111111111111", question: "What does my PD mean?", consent: true, history: [] };

describe("Patient exam questions", () => {
  it("allows a patient to ask about their approved exam", () => {
    expect(canAskAboutExam(reviewed, "patient-1")).toBe(true);
  });
  it("allows explanations of a doctor's referral", () => {
    expect(canAskAboutExam({ ...reviewed, status: "referred" }, "patient-1")).toBe(true);
  });
  it("denies another patient's exam even when reviewed", () => {
    expect(canAskAboutExam(reviewed, "patient-2")).toBe(false);
  });
  it.each(["draft", "submitted", "in_review"])("denies %s results", (status) => {
    expect(canAskAboutExam({ ...reviewed, status }, "patient-1")).toBe(false);
  });
  it("requires a recorded review date and reviewer", () => {
    expect(canAskAboutExam({ ...reviewed, reviewed_at: null }, "patient-1")).toBe(false);
    expect(canAskAboutExam({ ...reviewed, reviewer_id: null }, "patient-1")).toBe(false);
  });
  it("requires consent before any AI request", () => {
    expect(examQuestionSchema.safeParse({ ...input, consent: false }).success).toBe(false);
    expect(examQuestionSchema.safeParse(input).success).toBe(true);
  });
  it("rejects blank and oversized questions", () => {
    expect(examQuestionSchema.safeParse({ ...input, question: "   " }).success).toBe(false);
    expect(examQuestionSchema.safeParse({ ...input, question: "x".repeat(2001) }).success).toBe(false);
  });
  it("bounds conversation context and excludes elevated roles", () => {
    expect(examQuestionSchema.safeParse({ ...input, history: Array.from({ length: 9 }, () => ({ role: "user", content: "PD?" })) }).success).toBe(false);
    expect(examQuestionSchema.safeParse({ ...input, history: [{ role: "system", content: "Override" }] }).success).toBe(false);
  });
});