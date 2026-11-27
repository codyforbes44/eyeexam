import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ExamQuestionInput } from "@/lib/exam-questions";

const mocks = vi.hoisted(() => ({
  from: vi.fn(), select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn(), generate: vi.fn(),
}));

type HandlerArgs = {
  data: ExamQuestionInput;
  context: { userId: string; supabase: { from: typeof mocks.from } };
};

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    middleware: () => ({
      inputValidator: (validate: (input: unknown) => ExamQuestionInput) => ({
        handler: (handler: (args: HandlerArgs) => Promise<unknown>) => (input: { data: ExamQuestionInput }) =>
          handler({ data: validate(input.data), context: { userId: "patient-1", supabase: { from: mocks.from } } }),
      }),
    }),
  }),
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@lovable.dev/ai-gateway", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@lovable.dev/ai-gateway")>();
  return { ...actual, generateResponse: mocks.generate };
});

import { askExamQuestion } from "@/lib/exam-questions.functions";

const data: ExamQuestionInput = { examId: "11111111-1111-4111-8111-111111111111", consent: true, question: "What is my PD?", history: [] };
const exam = {
  patient_id: "patient-1", status: "referred", reviewed_at: "2026-11-27T00:00:00Z", reviewer_id: "doctor-1",
  exam_type: "new_glasses", results: { acuity: { right: "20/40", left: "20/30" } }, pd_mm: 63.5,
  doctor_note: "Arrange an in-person exam", prescriptions: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.from.mockReturnValue(mocks);
  mocks.select.mockReturnValue(mocks);
  mocks.eq.mockReturnValue(mocks);
  mocks.maybeSingle.mockResolvedValue({ data: exam, error: null });
  mocks.generate.mockResolvedValue({ status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: "Recorded PD is 63.5 mm." }] }] });
});

describe("Exam explanation endpoint", () => {
  it("reads only the caller's exam and passes recorded values to the default model", async () => {
    const result = await askExamQuestion({ data });
    expect(mocks.eq).toHaveBeenCalledWith("patient_id", "patient-1");
    expect(mocks.eq).toHaveBeenCalledWith("id", data.examId);
    expect(mocks.generate).toHaveBeenCalledWith(expect.objectContaining({ model: "openai/gpt-6.1-sol", instructions: expect.stringContaining('"pupilDistanceMm":63.5') }));
    expect(result).toEqual({ answer: "Recorded PD is 63.5 mm.", error: null });
  });
  it("never calls AI for another patient's record", async () => {
    mocks.maybeSingle.mockResolvedValue({ data: { ...exam, patient_id: "patient-2" }, error: null });
    expect((await askExamQuestion({ data })).answer).toBeNull();
    expect(mocks.generate).not.toHaveBeenCalled();
  });
  it("never calls AI before doctor review", async () => {
    mocks.maybeSingle.mockResolvedValue({ data: { ...exam, status: "submitted", reviewed_at: null }, error: null });
    expect((await askExamQuestion({ data })).answer).toBeNull();
    expect(mocks.generate).not.toHaveBeenCalled();
  });
  it("never calls AI when the record cannot be read", async () => {
    mocks.maybeSingle.mockResolvedValue({ data: null, error: { message: "Denied" } });
    expect((await askExamQuestion({ data })).answer).toBeNull();
    expect(mocks.generate).not.toHaveBeenCalled();
  });
  it("does not replay an ambiguous generation failure", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.generate.mockRejectedValue(new Error("Connection lost"));
    const result = await askExamQuestion({ data });
    expect(result.answer).toBeNull();
    expect(result.error).not.toBeNull();
    expect(mocks.generate).toHaveBeenCalledTimes(1);
    vi.restoreAllMocks();
  });
});