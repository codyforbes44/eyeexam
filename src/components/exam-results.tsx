import type { Json } from "@/integrations/supabase/types";

type Obj = Record<string, unknown>;
const asObj = (v: Json | unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const show = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));

export function ExamResults({ results, pd }: { results: Json; pd: number | null }) {
  const r = asObj(results);
  const acuity = asObj(r["acuity"]);
  const astig = asObj(r["astigmatism"]);
  const duo = asObj(r["duochrome"]);
  const color = asObj(r["color"]);
  const rows: [string, string, string][] = [
    ["Distance chart", show(acuity["right"] ?? "Below 20/200"), show(acuity["left"] ?? "Below 20/200")],
    [
      "Astigmatism dial (darkest)",
      astig["right"] ? `${String(astig["right"])}–${Number(astig["right"]) + 6} o'clock` : "Even",
      astig["left"] ? `${String(astig["left"])}–${Number(astig["left"]) + 6} o'clock` : "Even",
    ],
    ["Red/green sharper", show(duo["right"]), show(duo["left"])],
  ];
  return (
    <div className="space-y-4">
      <table className="w-full overflow-hidden rounded-xl border bg-card text-sm">
        <thead className="bg-muted text-left">
          <tr>
            <th className="p-3 font-medium">Test</th>
            <th className="p-3 font-medium">Right (OD)</th>
            <th className="p-3 font-medium">Left (OS)</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map(([t, a, b]) => (
            <tr key={t}>
              <td className="p-3">{t}</td>
              <td className="p-3 font-mono">{a}</td>
              <td className="p-3 font-mono">{b}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border text-sm sm:grid-cols-4">
        {(
          [
            ["Contrast", r["contrastPercent"] ? `${String(r["contrastPercent"])}%` : "—"],
            ["Near", r["nearN"] ? `N${String(r["nearN"])}` : "—"],
            ["Color plates", color["total"] ? `${show(color["correct"])} / ${show(color["total"])}` : "—"],
            ["Pupil distance", pd ? `${pd} mm` : "—"],
            ["Avg. distance", r["avgDistanceMm"] ? `${Math.round(Number(r["avgDistanceMm"]) / 10)} cm` : "—"],
          ] as const
        ).map(([k, v]) => (
          <div key={k} className="bg-card p-3">
            <dt className="text-xs text-muted-foreground">{k}</dt>
            <dd className="font-mono">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
