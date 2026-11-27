import { createFileRoute, Link, notFound, useNavigate, type ErrorComponentProps } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { StatusBadge } from "@/components/status-badge";
import { ExamResults } from "@/components/exam-results";
import { supabase } from "@/integrations/supabase/client";
import { examQuery, meQuery } from "@/lib/queries";
import { EXAM_TYPE_LABEL, fmtDate } from "@/lib/format";
import { firstOf, type EyeRx, type RxValues } from "@/lib/rx";
import { prescriptionExpiry } from "@/lib/exam-logic";

export const Route = createFileRoute("/_authenticated/doctor/$examId")({
  head: () => ({ meta: [{ title: "Review exam — ClearSight" }, { name: "description", content: "Review a patient's exam." }, { property: "og:title", content: "Review exam — ClearSight" }, { property: "og:description", content: "Review recorded eye screening results and sign a prescription or referral." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  loader: async ({ context, params }) => {
    await context.queryClient.ensureQueryData(meQuery);
    const exam = await context.queryClient.ensureQueryData(examQuery(params.examId));
    if (!exam) throw notFound();
  },
  component: Review,
  errorComponent: ({ error }: ErrorComponentProps) => <p className="p-8">Couldn't load this exam: {error instanceof Error ? error.message : "unknown error"}</p>,
  notFoundComponent: () => (
    <p className="p-8">Exam not found. <Link to="/doctor" className="underline">Back to queue</Link></p>
  ),
});

const emptyEye: EyeRx = { sphere: "", cylinder: "", axis: "", add: "", baseCurve: "", diameter: "" };
type Obj = Record<string, unknown>;

function Review() {
  const { examId } = Route.useParams();
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: exam } = useSuspenseQuery(examQuery(examId));
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [mode, setMode] = useState<"approve" | "refer">("approve");
  const [kind, setKind] = useState<"glasses" | "contacts">(exam?.exam_type === "new_contacts" ? "contacts" : "glasses");
  const [values, setValues] = useState<RxValues>({
    od: { ...emptyEye }, os: { ...emptyEye }, pd: exam?.pd_mm ? String(exam.pd_mm) : "", brand: "",
  });
  const [signer, setSigner] = useState({ name: me?.fullName ?? "", license: "", state: "" });
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!exam || !me) return;
    if (exam.status === "submitted") {
      void supabase.from("exams").update({ status: "in_review", reviewer_id: me.id }).eq("id", exam.id)
        .then(() => qc.invalidateQueries({ queryKey: ["exams"] }));
    }
    if (exam.current_rx_file) {
      void supabase.storage.from("rx-uploads").createSignedUrl(exam.current_rx_file, 600)
        .then(({ data }) => setFileUrl(data?.signedUrl ?? null));
    }
  }, [exam, me, qc]);

  if (!me?.roles.includes("doctor")) return <p className="p-8">This page is for doctors.</p>;
  if (!exam) return null;
  const profile = firstOf(exam.profiles);
  const health = (exam.health ?? {}) as Obj;
  const currentRx = (exam.current_rx ?? null) as Obj | null;
  const closed = exam.status === "approved" || exam.status === "referred";

  async function decide() {
    if (!exam || !me) return;
    setBusy(true);
    try {
      if (mode === "approve") {
        if (!signer.name.trim() || !signer.license.trim() || !signer.state.trim()) {
          toast.error("Add your name, license number and state to sign.");
          return;
        }
        const now = new Date();
        const { error } = await supabase.from("prescriptions").insert({
          exam_id: exam.id, patient_id: exam.patient_id, doctor_id: me.id, kind,
          values: values as unknown as never,
          doctor_name: signer.name.trim(), license_number: signer.license.trim(), license_state: signer.state.trim(),
          signed_at: now.toISOString(), expires_at: prescriptionExpiry(kind, now).toISOString().slice(0, 10),
        });
        if (error) throw error;
      }
      const { error } = await supabase.from("exams").update({
        status: mode === "approve" ? "approved" : "referred",
        reviewer_id: me.id, reviewed_at: new Date().toISOString(), doctor_note: note || null,
      }).eq("id", exam.id);
      if (error) throw error;
      window.__lovableEvents?.track?.("project.doctor_review_completed", {});
      await qc.invalidateQueries({ queryKey: ["exams"] });
      await qc.invalidateQueries({ queryKey: ["exam", exam.id] });
      toast.success(mode === "approve" ? "Prescription signed" : "Patient referred");
      navigate({ to: "/doctor" });
    } catch (e) {
      console.error(e);
      toast.error("Couldn't save your decision. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const eyeField = (eye: "od" | "os", key: keyof EyeRx, label: string) => (
    <div className="space-y-1">
      <Label htmlFor={`${eye}-${key}`} className="text-xs">{label}</Label>
      <Input id={`${eye}-${key}`} className="font-mono" value={values[eye][key] ?? ""}
        onChange={(e) => setValues({ ...values, [eye]: { ...values[eye], [key]: e.target.value } })} />
    </div>
  );

  return (
    <main className="mx-auto grid max-w-6xl gap-8 px-4 py-10 lg:grid-cols-[minmax(0,1fr)_420px]">
      <div className="min-w-0 space-y-8">
        <div>
          <Link to="/doctor" className="text-sm text-muted-foreground hover:underline">← Queue</Link>
          <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
            <div className="min-w-0">
              <h1 className="truncate font-display text-4xl">{profile?.full_name || "Unnamed patient"}</h1>
              <p className="text-muted-foreground">
                {EXAM_TYPE_LABEL[exam.exam_type]} · age {String(health["age"] ?? "—")} · DOB {profile?.date_of_birth ?? "—"} · submitted {fmtDate(exam.submitted_at)}
              </p>
            </div>
            <StatusBadge status={exam.status} />
          </div>
        </div>
        {exam.flags.length > 0 && (
          <div className="rounded-xl border border-destructive bg-card p-4">
            <p className="font-semibold">Flags</p>
            <ul className="mt-1 list-disc pl-5 text-sm">{exam.flags.map((f) => <li key={f}>{f}</li>)}</ul>
          </div>
        )}
        <section className="space-y-3">
          <h2 className="font-display text-2xl">Results</h2>
          <ExamResults results={exam.results} pd={exam.pd_mm} />
        </section>
        {(currentRx || fileUrl) && (
          <section className="space-y-2">
            <h2 className="font-display text-2xl">Current prescription</h2>
            {currentRx && (
              <p className="text-sm">
                {String(currentRx["summary"] || "No typed values")}
                {currentRx["contactBrand"] ? ` · Brand: ${String(currentRx["contactBrand"])}` : ""}
                {currentRx["issued"] ? ` · Issued ${String(currentRx["issued"])}` : ""}
              </p>
            )}
            {fileUrl && <a href={fileUrl} target="_blank" rel="noreferrer" className="text-sm font-medium text-primary underline">Open uploaded file</a>}
          </section>
        )}
      </div>

      <aside className="h-fit space-y-5 rounded-2xl border bg-card p-5 lg:sticky lg:top-6">
        {closed ? (
          <p>This exam was {exam.status === "approved" ? "approved" : "referred"} {fmtDate(exam.reviewed_at)}.{exam.doctor_note ? ` Note: ${exam.doctor_note}` : ""}</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2">
              <Button variant={mode === "approve" ? "default" : "outline"} onClick={() => setMode("approve")}>Write prescription</Button>
              <Button variant={mode === "refer" ? "destructive" : "outline"} onClick={() => setMode("refer")}>Refer in person</Button>
            </div>
            {mode === "approve" && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <Button size="sm" variant={kind === "glasses" ? "secondary" : "ghost"} onClick={() => setKind("glasses")}>Glasses</Button>
                  <Button size="sm" variant={kind === "contacts" ? "secondary" : "ghost"} onClick={() => setKind("contacts")}>Contacts</Button>
                </div>
                {(["od", "os"] as const).map((eye) => (
                  <fieldset key={eye} className="space-y-2">
                    <legend className="text-sm font-semibold">{eye === "od" ? "Right eye (OD)" : "Left eye (OS)"}</legend>
                    <div className="grid grid-cols-4 gap-2">
                      {eyeField(eye, "sphere", "Sphere")}{eyeField(eye, "cylinder", "Cyl")}{eyeField(eye, "axis", "Axis")}{eyeField(eye, "add", "Add")}
                    </div>
                    {kind === "contacts" && (
                      <div className="grid grid-cols-4 gap-2">{eyeField(eye, "baseCurve", "BC")}{eyeField(eye, "diameter", "Dia")}</div>
                    )}
                  </fieldset>
                ))}
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="pd" className="text-xs">PD (mm)</Label>
                    <Input id="pd" className="font-mono" value={values.pd} onChange={(e) => setValues({ ...values, pd: e.target.value })} />
                  </div>
                  {kind === "contacts" && (
                    <div className="space-y-1">
                      <Label htmlFor="brand" className="text-xs">Lens brand</Label>
                      <Input id="brand" value={values.brand ?? ""} onChange={(e) => setValues({ ...values, brand: e.target.value })} />
                    </div>
                  )}
                </div>
                <div className="space-y-2 border-t pt-4">
                  <p className="text-sm font-semibold">Signature</p>
                  <Input aria-label="Your full name" placeholder="Full name" value={signer.name} onChange={(e) => setSigner({ ...signer, name: e.target.value })} />
                  <div className="grid grid-cols-[minmax(0,1fr)_90px] gap-2">
                    <Input aria-label="License number" placeholder="License number" value={signer.license} onChange={(e) => setSigner({ ...signer, license: e.target.value })} />
                    <Input aria-label="State" placeholder="State" value={signer.state} onChange={(e) => setSigner({ ...signer, state: e.target.value })} />
                  </div>
                </div>
              </>
            )}
            <div className="space-y-1">
              <Label htmlFor="note">{mode === "refer" ? "Reason for referral (shown to patient)" : "Note to patient (optional)"}</Label>
              <Textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
            <Button className="w-full" disabled={busy || (mode === "refer" && !note.trim())} onClick={() => void decide()}>
              {mode === "approve" ? "Sign prescription" : "Send referral"}
            </Button>
          </>
        )}
      </aside>
    </main>
  );
}
