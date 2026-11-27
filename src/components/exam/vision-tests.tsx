import { useMemo, useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import {
  ACUITY_LINES,
  CONTRAST_STEPS,
  NEAR_SIZES,
  SLOAN_LETTERS,
  letterHeightPx,
  scoreAcuity,
  type AcuityLineResult,
} from "@/lib/exam-logic";

const LETTERS_PER_LINE = 3;

function randomLetter(exclude?: string) {
  const pool = SLOAN_LETTERS.filter((l) => l !== exclude);
  return pool[Math.floor(Math.random() * pool.length)] ?? "C";
}

function LetterPad({ onPick }: { onPick: (l: string | null) => void }) {
  return (
    <div className="grid grid-cols-5 gap-2 sm:grid-cols-11">
      {SLOAN_LETTERS.map((l) => (
        <Button key={l} variant="outline" className="h-12 font-mono text-lg" onClick={() => onPick(l)}>
          {l}
        </Button>
      ))}
      <Button variant="secondary" className="col-span-5 h-12 sm:col-span-1" onClick={() => onPick(null)}>
        Can't see
      </Button>
    </div>
  );
}

function ChartPanel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`flex min-h-[260px] items-center justify-center rounded-xl border bg-chart-paper p-6 ${className}`}>
      {children}
    </div>
  );
}

export type Eye = "right" | "left";

export function EyeInstruction({ eye }: { eye: Eye }) {
  const cover = eye === "right" ? "left" : "right";
  return (
    <p className="rounded-lg bg-secondary px-4 py-3 text-sm text-secondary-foreground">
      Testing your <strong>{eye} eye</strong>. Gently cover your {cover} eye with your palm. Keep glasses or contacts off
      unless you're checking a renewal while wearing them.
    </p>
  );
}

/** Snellen acuity: 3 letters per line, stop at the first failed line. */
export function AcuityTest({
  eye,
  distanceMm,
  pxPerMm,
  onDone,
}: {
  eye: Eye;
  distanceMm: number;
  pxPerMm: number;
  onDone: (score: string | null, lines: AcuityLineResult[]) => void;
}) {
  const [lineIdx, setLineIdx] = useState(0);
  const [shown, setShown] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [letter, setLetter] = useState(() => randomLetter());
  const [results, setResults] = useState<AcuityLineResult[]>([]);
  const frozenDistance = useRef(distanceMm);
  const denominator = ACUITY_LINES[lineIdx] ?? 20;
  if (shown === 0) frozenDistance.current = distanceMm;
  const size = letterHeightPx(denominator, frozenDistance.current, pxPerMm);

  function pick(l: string | null) {
    const nextShown = shown + 1;
    const nextCorrect = correct + (l === letter ? 1 : 0);
    if (nextShown < LETTERS_PER_LINE) {
      setShown(nextShown);
      setCorrect(nextCorrect);
      setLetter(randomLetter(letter));
      return;
    }
    const line = { denominator, shown: nextShown, correct: nextCorrect };
    const all = [...results, line];
    const passed = nextCorrect >= Math.ceil(LETTERS_PER_LINE * 0.6);
    if (!passed || lineIdx === ACUITY_LINES.length - 1) {
      onDone(scoreAcuity(all), all);
      return;
    }
    setResults(all);
    setLineIdx(lineIdx + 1);
    setShown(0);
    setCorrect(0);
    setLetter(randomLetter(letter));
  }

  return (
    <div className="space-y-4">
      <EyeInstruction eye={eye} />
      <ChartPanel>
        <span
          className="select-none font-mono font-bold leading-none text-chart-ink"
          style={{ fontSize: `${Math.max(size, 4)}px` }}
          aria-label="Test letter"
        >
          {letter}
        </span>
      </ChartPanel>
      <p className="text-center text-xs text-muted-foreground">
        Line 20/{denominator} · letter {shown + 1} of {LETTERS_PER_LINE}
      </p>
      <LetterPad onPick={pick} />
    </div>
  );
}

/** Astigmatism clock dial. */
export function AstigmatismTest({ eye, onDone }: { eye: Eye; onDone: (darkerAt: number | null) => void }) {
  const [asking, setAsking] = useState(false);
  const lines = Array.from({ length: 6 }, (_, i) => i * 30);
  return (
    <div className="space-y-4">
      <EyeInstruction eye={eye} />
      <ChartPanel>
        <svg viewBox="-110 -110 220 220" className="h-64 w-64" aria-label="Astigmatism dial">
          {lines.map((deg) =>
            [-3, 0, 3].map((o) => (
              <line
                key={`${deg}-${o}`}
                x1={-95}
                y1={o}
                x2={95}
                y2={o}
                stroke="var(--chart-ink)"
                strokeWidth={1.4}
                transform={`rotate(${deg})`}
              />
            )),
          )}
          {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((h, i) => (
            <text
              key={h}
              x={Math.sin((i * Math.PI) / 6) * 105}
              y={-Math.cos((i * Math.PI) / 6) * 105 + 4}
              fontSize={10}
              textAnchor="middle"
              fill="var(--chart-ink)"
            >
              {h}
            </text>
          ))}
        </svg>
      </ChartPanel>
      {!asking ? (
        <div className="space-y-2">
          <p className="font-medium">Do all the lines look equally dark and sharp?</p>
          <div className="flex gap-2">
            <Button onClick={() => onDone(null)}>Yes, all the same</Button>
            <Button variant="outline" onClick={() => setAsking(true)}>
              No, some look darker
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="font-medium">Which clock number lines up with the darkest lines?</p>
          <div className="grid grid-cols-6 gap-2">
            {[1, 2, 3, 4, 5, 6].map((h) => (
              <Button key={h} variant="outline" onClick={() => onDone(h)}>
                {h} / {h + 6}
              </Button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Red/green duochrome balance. */
export function DuochromeTest({ eye, onDone }: { eye: Eye; onDone: (sharper: "red" | "green" | "same") => void }) {
  return (
    <div className="space-y-4">
      <EyeInstruction eye={eye} />
      <div className="grid grid-cols-2 overflow-hidden rounded-xl border">
        <div className="flex h-56 items-center justify-center bg-duo-red">
          <span className="font-mono text-4xl font-bold text-chart-ink">O Z S</span>
        </div>
        <div className="flex h-56 items-center justify-center bg-duo-green">
          <span className="font-mono text-4xl font-bold text-chart-ink">O Z S</span>
        </div>
      </div>
      <p className="font-medium">Which side's letters look sharper and blacker?</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => onDone("red")}>Red side</Button>
        <Button variant="outline" onClick={() => onDone("same")}>About the same</Button>
        <Button variant="outline" onClick={() => onDone("green")}>Green side</Button>
      </div>
    </div>
  );
}

/** Contrast sensitivity: large letters fading toward the background. */
export function ContrastTest({ onDone }: { onDone: (lowestPercent: number | null) => void }) {
  const [step, setStep] = useState(0);
  const [letter, setLetter] = useState(() => randomLetter());
  const [misses, setMisses] = useState(0);
  const [best, setBest] = useState<number | null>(null);
  const pct = CONTRAST_STEPS[step] ?? 100;
  function pick(l: string | null) {
    if (l === letter) {
      const nb = pct;
      if (step === CONTRAST_STEPS.length - 1) return onDone(nb);
      setBest(nb);
      setStep(step + 1);
      setMisses(0);
    } else if (misses >= 1) {
      return onDone(best);
    } else {
      setMisses(misses + 1);
    }
    setLetter(randomLetter(letter));
  }
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Use both eyes. Pick the letter, even if you have to guess.</p>
      <ChartPanel>
        <span
          className="select-none font-mono text-[120px] font-bold leading-none"
          style={{ color: `color-mix(in oklab, var(--chart-ink) ${pct}%, var(--chart-paper))` }}
          aria-label="Test letter"
        >
          {letter}
        </span>
      </ChartPanel>
      <LetterPad onPick={pick} />
    </div>
  );
}

const NEAR_TEXT =
  "The quiet harbour woke slowly as fishing boats returned with the morning tide and gulls circled above the market.";

/** Near reading: N-point text at true size, held at about 40 cm. */
export function NearTest({
  pxPerMm,
  distanceMm,
  onDone,
}: {
  pxPerMm: number;
  distanceMm: number;
  onDone: (smallestN: number | null) => void;
}) {
  // N-point: 1 point = 0.3528 mm; N size refers to the lowercase x-height-ish em box.
  const close = distanceMm > 0 && Math.abs(distanceMm - 400) <= 80;
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Hold your screen at a normal reading distance (about 40 cm / 16 in). Using both eyes, tap the smallest paragraph
        you can read comfortably.
      </p>
      <p className={`text-sm font-medium ${close ? "text-success" : "text-accent-foreground"}`}>
        {distanceMm > 0 ? `You're about ${Math.round(distanceMm / 10)} cm away` : "Looking for your face…"}
        {distanceMm > 0 && !close ? " — aim for about 40 cm" : ""}
      </p>
      <div className="space-y-2 rounded-xl border bg-chart-paper p-4">
        {NEAR_SIZES.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onDone(n)}
            className="block w-full rounded-md p-2 text-left text-chart-ink hover:bg-muted"
          >
            <span className="mr-2 font-mono text-xs text-muted-foreground">N{n}</span>
            <span style={{ fontSize: `${n * 0.3528 * pxPerMm}px`, fontFamily: "Times New Roman, serif" }}>{NEAR_TEXT}</span>
          </button>
        ))}
      </div>
      <Button variant="secondary" onClick={() => onDone(null)}>
        I can't read any of them
      </Button>
    </div>
  );
}

// Procedural pseudo-isochromatic plates (red/green confusion).
const PLATES = [12, 8, 29, 74, 6];
function drawPlate(canvas: HTMLCanvasElement, digit: number) {
  const size = 280;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const mask = document.createElement("canvas");
  mask.width = size;
  mask.height = size;
  const m = mask.getContext("2d");
  if (!m) return;
  m.fillStyle = "#000";
  m.font = "bold 150px Arial";
  m.textAlign = "center";
  m.textBaseline = "middle";
  m.fillText(String(digit), size / 2, size / 2 + 8);
  const md = m.getImageData(0, 0, size, size).data;
  ctx.clearRect(0, 0, size, size);
  const fg = ["#d9774a", "#e08a55", "#c96a3e", "#e39b66"];
  const bg = ["#9aa564", "#a8b072", "#8b9a5b", "#b5b884", "#c3b98a"];
  for (let i = 0; i < 1400; i++) {
    const r = 3 + Math.random() * 6;
    const a = Math.random() * Math.PI * 2;
    const rad = Math.sqrt(Math.random()) * (size / 2 - r);
    const x = size / 2 + Math.cos(a) * rad;
    const y = size / 2 + Math.sin(a) * rad;
    const inside = (md[(Math.floor(y) * size + Math.floor(x)) * 4 + 3] ?? 0) > 0;
    const pal = inside ? fg : bg;
    ctx.fillStyle = pal[Math.floor(Math.random() * pal.length)] ?? "#999";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function ColorTest({ onDone }: { onDone: (correct: number, total: number) => void }) {
  const [idx, setIdx] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [answer, setAnswer] = useState("");
  const ref = useRef<HTMLCanvasElement | null>(null);
  const digit = PLATES[idx] ?? 12;
  useEffect(() => {
    if (ref.current) drawPlate(ref.current, digit);
  }, [digit]);
  function submit(value: string) {
    const c = correct + (value.trim() === String(digit) ? 1 : 0);
    if (idx === PLATES.length - 1) return onDone(c, PLATES.length);
    setCorrect(c);
    setIdx(idx + 1);
    setAnswer("");
  }
  const keypad = useMemo(() => ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"], []);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Using both eyes, type the number you see in the circle.</p>
      <div className="flex justify-center">
        <canvas ref={ref} className="h-64 w-64 rounded-full" aria-label={`Color plate ${idx + 1}`} />
      </div>
      <div className="mx-auto flex max-w-sm items-center gap-2">
        <div className="flex h-12 flex-1 items-center rounded-md border px-4 font-mono text-xl" aria-label="Your answer">
          {answer || <span className="text-muted-foreground">—</span>}
        </div>
        <Button onClick={() => submit(answer)} disabled={!answer}>
          Next
        </Button>
      </div>
      <div className="mx-auto grid max-w-sm grid-cols-5 gap-2">
        {keypad.map((k) => (
          <Button key={k} variant="outline" onClick={() => setAnswer((a) => (a + k).slice(0, 2))}>
            {k}
          </Button>
        ))}
        <Button variant="ghost" className="col-span-3" onClick={() => setAnswer("")}>Clear</Button>
        <Button variant="secondary" className="col-span-2" onClick={() => submit("")}>No number</Button>
      </div>
      <p className="text-center text-xs text-muted-foreground">Plate {idx + 1} of {PLATES.length}</p>
    </div>
  );
}
