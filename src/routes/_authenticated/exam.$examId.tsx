import { createFileRoute, Link, notFound, type ErrorComponentProps } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/status-badge";
import { ExamResults } from "@/components/exam-results";
import { ExamQuestions } from "@/components/exam-questions";
import { canAskAboutExam } from "@/lib/exam-questions";
import { examQuery, meQuery } from "@/lib/queries";
import { EXAM_TYPE_LABEL, fmtDate } from "@/lib/format";
import { downloadRxPdf, firstOf, type RxRecord } from "@/lib/rx";

export const Route = createFileRoute("/_authenticated/exam/$examId")({
  head: () => ({ meta: [
    { title: "Exam results and questions — ClearSight" },
    { name: "description", content: "Your reviewed eye exam, signed prescription and AI explanations of recorded results." },
    { property: "og:title", content: "Exam results and questions — ClearSight" },
    { property: "og:description", content: "Your reviewed eye exam, prescription and questions about your results." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  loader: async ({ context, params }) => {
    const exam = await context.queryClient.ensureQueryData(examQuery(params.examId));
    if (!exam) throw notFound();
  },
  component: ExamPage,
  errorComponent: ({ error }: ErrorComponentProps) => <p className="p-8">Couldn't load this exam: {error instanceof Error ? error.message : "unknown error"}</p>,
  notFoundComponent: () => (
    <p className="p-8">
      Exam not found. <Link to="/dashboard" className="underline">Back to my exams</Link>
    </p>
  ),
});

function ExamPage() {
  const { examId } = Route.useParams();
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: exam } = useSuspenseQuery(examQuery(examId));
  if (!exam) return null;
  const rx = firstOf(exam.prescriptions) as unknown as RxRecord | null;
  const profile = firstOf(exam.profiles);
  return (
    <main className="mx-auto max-w-3xl space-y-8 px-4 py-10">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">Submitted {fmtDate(exam.submitted_at)}</p>
          <h1 className="font-display text-4xl">{EXAM_TYPE_LABEL[exam.exam_type]} exam</h1>
        </div>
        <StatusBadge status={exam.status} />
      </div>

      {exam.status === "submitted" || exam.status === "in_review" ? (
        <p className="rounded-xl bg-secondary p-4 text-secondary-foreground">
          A licensed eye doctor is reviewing your results. You'll see your prescription here once it's signed.
        </p>
      ) : null}

      {exam.status === "referred" && (
        <div className="rounded-xl border border-destructive bg-card p-4">
          <p className="font-semibold">Your doctor recommends an in-person exam</p>
          {exam.doctor_note && <p className="mt-1 text-muted-foreground">{exam.doctor_note}</p>}
        </div>
      )}

      {rx && (
        <section className="space-y-4 rounded-2xl border bg-card p-6">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4">
            <div className="min-w-0">
              <h2 className="font-display text-2xl">Your {rx.kind === "contacts" ? "contact lens" : "glasses"} prescription</h2>
              <p className="text-sm text-muted-foreground">
                Signed by {rx.doctor_name} · valid until {fmtDate(rx.expires_at)}
              </p>
            </div>
            <Button onClick={async () => {
              await downloadRxPdf(rx, profile?.full_name ?? "", profile?.date_of_birth ?? null);
              window.__lovableEvents?.track?.("project.prescription_downloaded", {});
            }}>
              <Download /> PDF
            </Button>
          </div>
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr><th></th><th>Sphere</th><th>Cyl</th><th>Axis</th><th>Add</th>{rx.kind === "contacts" && <><th>BC</th><th>Dia</th></>}</tr>
            </thead>
            <tbody className="font-mono">
              {(["od", "os"] as const).map((eye) => {
                const e = rx.values[eye];
                return (
                  <tr key={eye}>
                    <td className="py-1 font-sans font-medium">{eye === "od" ? "Right" : "Left"}</td>
                    <td>{e.sphere || "—"}</td><td>{e.cylinder || "—"}</td><td>{e.axis || "—"}</td><td>{e.add || "—"}</td>
                    {rx.kind === "contacts" && <><td>{e.baseCurve || "—"}</td><td>{e.diameter || "—"}</td></>}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="text-sm">Pupil distance: <span className="font-mono">{rx.values.pd || "—"} mm</span>
            {rx.kind === "contacts" && rx.values.brand ? ` · Brand: ${rx.values.brand}` : ""}</p>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="font-display text-2xl">Your test results</h2>
        <ExamResults results={exam.results} pd={exam.pd_mm} />
      </section>
      {me && canAskAboutExam(exam, me.id) && <ExamQuestions key={exam.id} examId={exam.id} />}
    </main>
  );
}
