export interface EyeRx {
  sphere: string;
  cylinder: string;
  axis: string;
  add: string;
  baseCurve?: string;
  diameter?: string;
}
export interface RxValues {
  od: EyeRx;
  os: EyeRx;
  pd: string;
  brand?: string;
}

export interface RxRecord {
  id: string;
  kind: string;
  values: RxValues;
  doctor_name: string;
  license_number: string;
  license_state: string;
  signed_at: string;
  expires_at: string;
}

/** supabase-js returns a one-to-one embed as an object or a one-item array. */
export function firstOf<T>(v: T | T[] | null | undefined): T | null {
  if (Array.isArray(v)) return v[0] ?? null;
  return v ?? null;
}

export async function downloadRxPdf(rx: RxRecord, patientName: string, dob: string | null) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const v = rx.values;
  let y = 64;
  doc.setFont("times", "bold").setFontSize(22).text("ClearSight", 56, y);
  doc.setFont("helvetica", "normal").setFontSize(10).text(
    rx.kind === "contacts" ? "Contact Lens Prescription" : "Eyeglass Prescription",
    56,
    (y += 18),
  );
  y += 30;
  doc.setFontSize(11);
  doc.text(`Patient: ${patientName || "—"}`, 56, y);
  doc.text(`Date of birth: ${dob ?? "—"}`, 320, y);
  doc.text(`Issued: ${new Date(rx.signed_at).toLocaleDateString()}`, 56, (y += 16));
  doc.text(`Expires: ${new Date(rx.expires_at).toLocaleDateString()}`, 320, y);
  y += 30;
  const cols = rx.kind === "contacts" ? ["", "Sphere", "Cyl", "Axis", "Add", "BC", "Dia"] : ["", "Sphere", "Cyl", "Axis", "Add"];
  const xs = cols.map((_, i) => 56 + i * 72);
  doc.setFont("helvetica", "bold");
  cols.forEach((c, i) => doc.text(c, xs[i] ?? 56, y));
  doc.setFont("helvetica", "normal");
  (
    [
      ["OD (right)", v.od],
      ["OS (left)", v.os],
    ] as const
  ).forEach(([label, e]) => {
    y += 20;
    const row = [label, e.sphere, e.cylinder, e.axis, e.add];
    if (rx.kind === "contacts") row.push(e.baseCurve ?? "", e.diameter ?? "");
    row.forEach((c, i) => doc.text(c || "—", xs[i] ?? 56, y));
  });
  y += 28;
  doc.text(`Pupil distance: ${v.pd || "—"} mm`, 56, y);
  if (rx.kind === "contacts") doc.text(`Lens brand: ${v.brand || "—"}`, 320, y);
  y += 50;
  doc.setFont("times", "italic").setFontSize(16).text(rx.doctor_name, 56, y);
  doc.setFont("helvetica", "normal").setFontSize(10);
  doc.line(56, y + 6, 300, y + 6);
  doc.text(`Electronically signed · License ${rx.license_number} (${rx.license_state})`, 56, y + 20);
  doc.setFontSize(8).text(
    "Based on a remote vision screening reviewed by the doctor above. Not a substitute for a comprehensive eye health exam.",
    56,
    740,
  );
  await doc.save(`prescription-${rx.signed_at.slice(0, 10)}.pdf`, { returnPromise: true });
}
