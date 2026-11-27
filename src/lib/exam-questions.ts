import { z } from "zod";

export const examQuestionSchema = z.object({
  examId: z.uuid(),
  question: z.string().trim().min(1).max(2000),
  consent: z.literal(true),
  history: z.array(z.object({
    role: z.enum(["user", "assistant"]),
    content: z.string().min(1).max(6000),
  })).max(8),
});

export type ExamQuestionInput = z.infer<typeof examQuestionSchema>;
export type QuestionMessage = ExamQuestionInput["history"][number];

export function canAskAboutExam(exam: {
  patient_id: string;
  status: string;
  reviewed_at: string | null;
  reviewer_id: string | null;
}, userId: string) {
  return exam.patient_id === userId && !!exam.reviewed_at && !!exam.reviewer_id
    && (exam.status === "approved" || exam.status === "referred");
}