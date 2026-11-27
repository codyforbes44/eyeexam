import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Camera, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Slider } from "@/components/ui/slider";
import { supabase } from "@/integrations/supabase/client";
import { useFaceTracker } from "@/hooks/use-face-tracker";
import { meQuery } from "@/lib/queries";
import {
  AcuityTest,
  AstigmatismTest,
  ColorTest,
  ContrastTest,
  DuochromeTest,
  NearTest,
} from "@/components/exam/vision-tests";
import {
  averagePd,
  canTakeOnlineExam,
  CARD_WIDTH_MM,
  healthFlags,
  pxPerMm as toPxPerMm,
  type HealthAnswers,
} from "@/lib/exam-logic";

export const Route = createFileRoute("/_authenticated/exam/new")({
  head: () => ({
    meta: [
      { title: "New eye exam — ClearSight" },
      { name: "description", content: "Take your at-home vision tests for doctor review." },
      { property: "og:title", content: "New eye exam — ClearSight" },
      { property: "og:description", content: "Take ClearSight vision screening tests for licensed doctor review." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ExamWizard,
});

type ExamType = "new_glasses" | "new_contacts" | "renewal";

const STEPS = [
  "Health",
  "Exam type",
  "Screen size",
  "Camera",
  "Right eye chart",
  "Left eye chart",
  "Right eye dial",
  "Left eye dial",
  "Right eye red/green",
  "Left eye red/green",
  "Contrast",
  "Near vision",
  "Color vision",
  "Pupil distance",
  "Review",
] as const;

const CAMERA_FROM = 3;
const CAMERA_TO = 13;

interface Results {
  acuity: { right: string | null; left: string | null };
  astigmatism: { right: number | null; left: number | null };
  duochrome: { right: string | null; left: string | null };
  contrastPercent: number | null;
  nearN: number | null;
  color: { correct: number; total: number } | null;
  distancesMm: number[];
}

function ExamWizard() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: me } = useQuery(meQuery);
  const tracker = useFaceTracker();
  const [step, setStep] = useState(0);
  const [health, setHealth] = useState<HealthAnswers>({
    age: 30,
    suddenVisionLoss: false,
    eyePain: false,
    flashesOrFloaters: false,
    recentInjury: false,
    doubleVision: false,
    diabetes: false,
    glaucoma: false,
    lastInPersonExamYears: 1,
  });
  const [examType, setExamType] = useState<ExamType>("new_glasses");
  const [currentRx, setCurrentRx] = useState({ summary: "", contactBrand: "", issued: "" });
  const [rxFile, setRxFile] = useState<File | null>(null);
  const [cardPx, setCardPx] = useState(Math.round((CARD_WIDTH_MM * 96) / 25.4));
  const [results, setResults] = useState<Results>({
    acuity: { right: null, left: null },
    astigmatism: { right: null, left: null },
    duochrome: { right: null, left: null },
    contrastPercent: null,
    nearN: null,
    color: null,
    distancesMm: [],
  });
  const [pdReadings, setPdReadings] = useState<number[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const ppm = toPxPerMm(cardPx);
  const dist = tracker.reading.faceFound ? tracker.reading.distanceMm : 0;
  const next = () => setStep((s) => s + 1);
  const record = (patch: Partial<Results>) => {
    setResults((r) => ({ ...r, ...patch, distancesMm: dist ? [...r.distancesMm, dist] : r.distancesMm }));
    next();
  };
  const showCamera = step >= CAMERA_FROM && step <= CAMERA_TO;
  const flags = healthFlags(health);
  const pd = averagePd(pdReadings);

  async function submit() {
    if (!me) return;
    setSubmitting(true);
    try {
      let filePath: string | null = null;
      if (rxFile) {
        filePath = `${me.id}/${Date.now()}-${rxFile.name.replace(/[^\w.-]/g, "_")}`;
        const { error } = await supabase.storage.from("rx-uploads").upload(filePath, rxFile);
        if (error) throw error;
      }
      const avgDist = results.distancesMm.length
        ? Math.round(results.distancesMm.reduce((a, b) => a + b, 0) / results.distancesMm.length)
        : null;
      const { data, error } = await supabase
        .from("exams")
        .insert({
          patient_id: me.id,
          exam_type: examType,
          status: "submitted",
          health: { ...health },
          results: { ...results, pxPerMm: ppm, avgDistanceMm: avgDist, pdReadings },
          pd_mm: pd,
          current_rx: examType === "renewal" ? currentRx : null,
          current_rx_file: filePath,
          flags: flags.review,
          submitted_at: new Date().toISOString(),
        })
        .select("id")
        .single();
      if (error) throw error;
      window.__lovableEvents?.track?.("project.exam_submitted", {});
      tracker.stop();
      await qc.invalidateQueries({ queryKey: ["exams"] });
      toast.success("Sent to a doctor for review");
      navigate({ to: "/exam/$examId", params: { examId: data.id } });
    } catch (e) {
      console.error(e);
      toast.error("Couldn't submit your exam. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <div className="mb-6 space-y-2">
        <div className="flex items-baseline justify-between gap-4">
          <h1 className="font-display text-3xl">{STEPS[step]}</h1>
          <span className="shrink-0 text-sm text-muted-foreground">
            Step {step + 1} of {STEPS.length}
          </span>
        </div>
        <Progress value={((step + 1) / STEPS.length) * 100} />
      </div>

      {/* One video element for the whole exam, so the camera stays on between tests. */}
      <div className={showCamera ? "mb-6 flex items-center gap-4 rounded-xl border bg-card p-3" : "hidden"}>
        <video
          ref={tracker.videoRef}
          playsInline
          muted
          className="h-20 w-28 shrink-0 -scale-x-100 rounded-lg bg-muted object-cover"
        />
        <div className="min-w-0 text-sm">
          {tracker.status === "running" ? (
            tracker.reading.faceFound ? (
              <p>
                Distance: <strong>{Math.round(dist / 10)} cm</strong>
                {tracker.reading.brightness < 60 && <span className="ml-2 text-destructive">· Too dark — add light</span>}
              </p>
            ) : (
              <p className="text-accent-foreground">Can't see your face — look at the screen.</p>
            )
          ) : (
            <p className="text-muted-foreground">Camera off</p>
          )}
          <p className="text-xs text-muted-foreground">Video never leaves your device. Only measurements are saved.</p>
        </div>
      </div>

      {step === 0 && (
        <HealthStep
          health={health}
          setHealth={setHealth}
          onNext={next}
        />
      )}

      {step === 1 && (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-3">
            {(
              [
                ["new_glasses", "Glasses", "A new glasses prescription"],
                ["new_contacts", "Contacts", "A new contact lens prescription"],
                ["renewal", "Renewal", "Renew a prescription you already have"],
              ] as const
            ).map(([v, title, desc]) => (
              <button
                key={v}
                type="button"
                onClick={() => setExamType(v)}
                className={`rounded-xl border p-4 text-left transition-colors ${examType === v ? "border-primary bg-secondary" : "bg-card hover:bg-muted"}`}
              >
                <p className="font-semibold">{title}</p>
                <p className="text-sm text-muted-foreground">{desc}</p>
              </button>
            ))}
          </div>
          {examType === "new_contacts" && (
            <p className="rounded-lg bg-muted p-3 text-sm">
              Contact lens prescriptions usually need a prior in-person fitting. The doctor may ask for your current lens
              details or refer you.
            </p>
          )}
          {examType === "renewal" && (
            <div className="space-y-4 rounded-xl border bg-card p-4">
              <div className="space-y-1">
                <Label htmlFor="rx-file">Photo or PDF of your current prescription</Label>
                <Input
                  id="rx-file"
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={(e) => setRxFile(e.target.files?.[0] ?? null)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="rx-summary">Or type the values (optional)</Label>
                <Input
                  id="rx-summary"
                  placeholder="OD -1.25 -0.50 x 180, OS -1.00"
                  value={currentRx.summary}
                  onChange={(e) => setCurrentRx({ ...currentRx, summary: e.target.value })}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="rx-brand">Contact lens brand (if any)</Label>
                  <Input
                    id="rx-brand"
                    value={currentRx.contactBrand}
                    onChange={(e) => setCurrentRx({ ...currentRx, contactBrand: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="rx-issued">Date issued</Label>
                  <Input
                    id="rx-issued"
                    type="date"
                    value={currentRx.issued}
                    onChange={(e) => setCurrentRx({ ...currentRx, issued: e.target.value })}
                  />
                </div>
              </div>
            </div>
          )}
          <Button
            onClick={next}
            disabled={examType === "renewal" && !rxFile && !currentRx.summary.trim()}
          >
            Continue
          </Button>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-6">
          <p className="text-muted-foreground">
            Hold any bank or ID card flat against the screen and drag the slider until the outline matches its width
            exactly. This lets us draw letters at their true size.
          </p>
          <div className="flex justify-center overflow-hidden py-4">
            <div
              className="flex aspect-[85.6/53.98] items-center justify-center rounded-xl border-2 border-dashed border-primary bg-secondary/50 text-sm text-muted-foreground"
              style={{ width: `${cardPx}px` }}
            >
              Card outline
            </div>
          </div>
          <Slider
            aria-label="Card width"
            min={180}
            max={700}
            step={1}
            value={[cardPx]}
            onValueChange={(v) => setCardPx(v[0] ?? cardPx)}
          />
          <Button onClick={next}>It matches</Button>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <p className="text-muted-foreground">
            We use your camera to measure how far you sit from the screen, so each letter is the right size, and to
            measure your pupil distance. Sit at arm's length in a well-lit room, facing the screen.
          </p>
          {tracker.status === "idle" || tracker.status === "error" ? (
            <Button onClick={() => void tracker.start()}>
              <Camera /> Turn on camera
            </Button>
          ) : tracker.status === "loading" ? (
            <Button disabled>
              <Loader2 className="animate-spin" /> Starting camera…
            </Button>
          ) : tracker.status === "denied" ? (
            <p className="text-destructive">
              Camera access was blocked. Allow camera access in your browser settings, then reload this page.
            </p>
          ) : null}
          {tracker.status === "error" && (
            <p className="text-sm text-destructive">The camera couldn't start. Check no other app is using it.</p>
          )}
          {tracker.status === "running" && (
            <div className="space-y-3">
              <DistanceHint distanceMm={dist} />
              <Button onClick={next} disabled={!tracker.reading.faceFound}>
                I'm in position
              </Button>
            </div>
          )}
        </div>
      )}

      {step === 4 && (
        <AcuityTest key="r" eye="right" distanceMm={dist || 600} pxPerMm={ppm}
          onDone={(s) => record({ acuity: { ...results.acuity, right: s } })} />
      )}
      {step === 5 && (
        <AcuityTest key="l" eye="left" distanceMm={dist || 600} pxPerMm={ppm}
          onDone={(s) => record({ acuity: { ...results.acuity, left: s } })} />
      )}
      {step === 6 && (
        <AstigmatismTest key="r" eye="right" onDone={(v) => record({ astigmatism: { ...results.astigmatism, right: v } })} />
      )}
      {step === 7 && (
        <AstigmatismTest key="l" eye="left" onDone={(v) => record({ astigmatism: { ...results.astigmatism, left: v } })} />
      )}
      {step === 8 && (
        <DuochromeTest key="r" eye="right" onDone={(v) => record({ duochrome: { ...results.duochrome, right: v } })} />
      )}
      {step === 9 && (
        <DuochromeTest key="l" eye="left" onDone={(v) => record({ duochrome: { ...results.duochrome, left: v } })} />
      )}
      {step === 10 && <ContrastTest onDone={(v) => record({ contrastPercent: v })} />}
      {step === 11 && <NearTest pxPerMm={ppm} distanceMm={dist} onDone={(v) => record({ nearN: v })} />}
      {step === 12 && <ColorTest onDone={(c, t) => record({ color: { correct: c, total: t } })} />}

      {step === 13 && (
        <div className="space-y-4">
          <p className="text-muted-foreground">
            Remove your glasses. Sit about 40–60 cm away, look straight into the camera and keep your head level. Take
            at least three readings.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={() => setPdReadings((r) => [...r, Math.round(tracker.reading.pdMm * 10) / 10])}
              disabled={!tracker.reading.faceFound}
            >
              Take reading
            </Button>
            {pdReadings.length > 0 && (
              <Button variant="ghost" onClick={() => setPdReadings([])}>Start over</Button>
            )}
          </div>
          <ul className="flex flex-wrap gap-2" aria-label="Readings">
            {pdReadings.map((r, i) => (
              <li key={i} className="rounded-full bg-muted px-3 py-1 font-mono text-sm">{r.toFixed(1)} mm</li>
            ))}
          </ul>
          {pd ? (
            <p className="text-lg">
              Your pupil distance: <strong className="font-mono">{pd.toFixed(1)} mm</strong>
            </p>
          ) : pdReadings.length >= 3 ? (
            <p className="text-sm text-accent-foreground">Readings vary too much. Hold still and take a few more.</p>
          ) : null}
          <div className="flex gap-2">
            <Button onClick={next} disabled={!pd}>Continue</Button>
            <Button variant="ghost" onClick={next}>Skip</Button>
          </div>
        </div>
      )}

      {step === 14 && (
        <div className="space-y-6">
          <dl className="grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-2">
            <Summary label="Right eye chart" value={results.acuity.right ?? "Below 20/200"} />
            <Summary label="Left eye chart" value={results.acuity.left ?? "Below 20/200"} />
            <Summary label="Contrast" value={results.contrastPercent ? `${results.contrastPercent}%` : "—"} />
            <Summary label="Near vision" value={results.nearN ? `N${results.nearN}` : "—"} />
            <Summary label="Color plates" value={results.color ? `${results.color.correct} / ${results.color.total}` : "—"} />
            <Summary label="Pupil distance" value={pd ? `${pd.toFixed(1)} mm` : "Not measured"} />
          </dl>
          {flags.review.length > 0 && (
            <p className="rounded-lg bg-muted p-3 text-sm">
              Your doctor will also see: {flags.review.join(", ")}.
            </p>
          )}
          <p className="text-sm text-muted-foreground">
            A licensed eye doctor will review your results. They may issue a prescription or ask you to see someone in
            person. This is not a full eye health exam.
          </p>
          <Button size="lg" onClick={() => void submit()} disabled={submitting}>
            {submitting ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} Send to doctor
          </Button>
        </div>
      )}
    </div>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-card p-4">
      <dt className="text-xs uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="font-mono text-lg">{value}</dd>
    </div>
  );
}

function DistanceHint({ distanceMm }: { distanceMm: number }) {
  if (!distanceMm) return <p className="text-accent-foreground">Looking for your face…</p>;
  const cm = Math.round(distanceMm / 10);
  const ok = cm >= 50 && cm <= 90;
  return (
    <p className={ok ? "text-success" : "text-accent-foreground"}>
      You're about {cm} cm away. {ok ? "Good — stay here for the tests." : cm < 50 ? "Move back a little." : "Move a bit closer."}
    </p>
  );
}

const YES_NO: { key: keyof HealthAnswers; label: string }[] = [
  { key: "suddenVisionLoss", label: "Sudden loss or dimming of vision" },
  { key: "eyePain", label: "Eye pain or a red, painful eye" },
  { key: "flashesOrFloaters", label: "New flashes of light or a shower of floaters" },
  { key: "recentInjury", label: "An eye injury in the last month" },
  { key: "doubleVision", label: "New double vision" },
  { key: "diabetes", label: "Diabetes" },
  { key: "glaucoma", label: "Glaucoma or high eye pressure" },
];

function HealthStep({
  health,
  setHealth,
  onNext,
}: {
  health: HealthAnswers;
  setHealth: (h: HealthAnswers) => void;
  onNext: () => void;
}) {
  const [checked, setChecked] = useState(false);
  const flags = healthFlags(health);
  const allowed = canTakeOnlineExam(health);
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="age">Your age</Label>
          <Input
            id="age"
            type="number"
            min={1}
            max={120}
            value={health.age}
            onChange={(e) => setHealth({ ...health, age: Number(e.target.value) })}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="last-exam">Years since your last in-person eye exam</Label>
          <Input
            id="last-exam"
            type="number"
            min={0}
            max={80}
            value={health.lastInPersonExamYears}
            onChange={(e) => setHealth({ ...health, lastInPersonExamYears: Number(e.target.value) })}
          />
        </div>
      </div>
      <fieldset className="space-y-2">
        <legend className="mb-2 font-medium">Do you have any of these? Tick all that apply.</legend>
        {YES_NO.map(({ key, label }) => (
          <label key={key} className="flex items-center gap-3 rounded-lg border bg-card p-3">
            <input
              type="checkbox"
              className="size-4 accent-[var(--primary)]"
              checked={Boolean(health[key])}
              onChange={(e) => setHealth({ ...health, [key]: e.target.checked })}
            />
            {label}
          </label>
        ))}
      </fieldset>
      {checked && !allowed ? (
        <div className="flex gap-3 rounded-xl border border-destructive bg-card p-4" role="alert">
          <AlertTriangle className="mt-0.5 shrink-0 text-destructive" />
          <div className="space-y-1">
            <p className="font-semibold">Please see an eye doctor in person</p>
            <p className="text-sm text-muted-foreground">
              {flags.urgent.length > 0
                ? `${flags.urgent.join(", ")} can be signs of a serious problem. Contact an eye doctor or urgent care today.`
                : "Online exams are only available to adults 18 and over."}
            </p>
            <Link to="/dashboard" className="text-sm font-medium text-primary underline">Back to my exams</Link>
          </div>
        </div>
      ) : (
        <Button
          onClick={() => {
            setChecked(true);
            if (canTakeOnlineExam(health)) {
              window.__lovableEvents?.track?.("project.exam_started", {});
              onNext();
            }
          }}
        >
          Continue
        </Button>
      )}
    </div>
  );
}
