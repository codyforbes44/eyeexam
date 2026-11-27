import { createFileRoute, Link } from "@tanstack/react-router";
import { Camera, CreditCard, FileCheck2, Ruler, ShieldCheck, Stethoscope } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/site-header";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "ClearSight — At-home eye exam, reviewed by a licensed doctor" },
      { name: "description", content: "Take a vision test with your webcam. A licensed eye doctor reviews it and signs your glasses or contacts prescription." },
      { property: "og:title", content: "ClearSight — At-home eye exam, reviewed by a doctor" },
      { property: "og:description", content: "Webcam vision tests, pupil distance measurement and doctor-signed prescriptions." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

const CHART = [
  { t: "E", s: "text-8xl" },
  { t: "F P", s: "text-6xl" },
  { t: "T O Z", s: "text-5xl" },
  { t: "L P E D", s: "text-4xl" },
  { t: "P E C F D", s: "text-3xl" },
  { t: "E D F C Z P", s: "text-2xl" },
  { t: "F E L O P Z D", s: "text-xl" },
];

function Landing() {
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5">
        <Logo />
        <Button asChild variant="outline" size="sm"><Link to="/auth">Sign in</Link></Button>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-12 lg:grid-cols-[1.2fr_1fr] lg:py-20">
        <div className="space-y-6">
          <p className="inline-flex items-center gap-2 rounded-full bg-secondary px-3 py-1 text-sm text-secondary-foreground">
            <Stethoscope className="size-4" /> Every exam reviewed by a licensed eye doctor
          </p>
          <h1 className="font-display text-5xl leading-[1.05] sm:text-6xl lg:text-7xl">
            Your prescription, <em className="text-primary">from the couch.</em>
          </h1>
          <p className="max-w-xl text-lg text-muted-foreground">
            Fifteen minutes of vision tests using your webcam. A doctor checks the results and signs a glasses or
            contacts prescription, renews the one you have, or tells you when you need to be seen in person.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg"><Link to="/auth">Start my exam</Link></Button>
            <Button asChild size="lg" variant="ghost"><a href="#how">How it works</a></Button>
          </div>
        </div>
        <div aria-hidden="true" className="relative rounded-[2rem] border bg-chart-paper p-8 pb-14 text-center shadow-xl">
          <div className="space-y-3 font-mono font-bold text-chart-ink">
            {CHART.map((r, i) => (
              <div key={i} className="grid grid-cols-[2rem_1fr_2rem] items-center">
                <span className="text-left text-[10px] font-normal text-muted-foreground">{i + 1}</span>
                <span className={`${r.s} leading-none tracking-[0.2em]`}>{r.t}</span>
                <span className="text-right text-[10px] font-normal text-muted-foreground">20/{[200, 100, 70, 50, 40, 30, 20][i]}</span>
              </div>
            ))}
          </div>
          <div className="absolute -bottom-5 left-1/2 -translate-x-1/2 rounded-full bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground shadow">
            Letters sized to your real distance
          </div>
        </div>
      </section>

      <section id="how" className="border-y bg-card">
        <div className="mx-auto grid max-w-6xl gap-px px-4 py-16 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: CreditCard, t: "Calibrate", d: "Hold a bank card to the screen so every letter is drawn at its true size." },
            { icon: Camera, t: "Test", d: "Your camera tracks distance while you read charts, dials and color plates, one eye at a time." },
            { icon: Ruler, t: "Measure PD", d: "We measure the distance between your pupils for ordering glasses online." },
            { icon: FileCheck2, t: "Doctor signs", d: "A licensed eye doctor reviews your results and signs your prescription PDF." },
          ].map(({ icon: Icon, t, d }, i) => (
            <div key={t} className="space-y-3 p-6">
              <span className="font-mono text-sm text-muted-foreground">0{i + 1}</span>
              <Icon className="size-6 text-primary" />
              <h3 className="font-display text-2xl">{t}</h3>
              <p className="text-muted-foreground">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-8 px-4 py-16 lg:grid-cols-3">
        {[
          { t: "New glasses", d: "Distance and near vision tests, astigmatism and red/green balance, reviewed for a new eyeglass prescription." },
          { t: "Contacts", d: "For people who already wear contacts. Bring your lens brand, base curve and diameter if you have them." },
          { t: "Renewal", d: "Upload your current prescription. If nothing has changed, a doctor can renew it." },
        ].map((c) => (
          <div key={c.t} className="rounded-2xl border bg-card p-6">
            <h3 className="font-display text-2xl">{c.t}</h3>
            <p className="mt-2 text-muted-foreground">{c.d}</p>
          </div>
        ))}
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-16">
        <div className="flex gap-4 rounded-2xl bg-secondary p-6 text-secondary-foreground">
          <ShieldCheck className="mt-1 size-6 shrink-0" />
          <div className="space-y-1 text-sm">
            <p className="font-semibold">This is a vision screening, not a full eye health exam.</p>
            <p>
              It can't check eye pressure, the retina or signs of disease. Adults 18+ only. If you have eye pain, sudden
              vision changes or new flashes and floaters, see an eye doctor in person right away. Your camera video stays
              on your device — only measurements are saved.
            </p>
          </div>
        </div>
      </section>

      <footer className="border-t py-8 text-center text-sm text-muted-foreground">© {new Date().getFullYear()} ClearSight</footer>
    </div>
  );
}
