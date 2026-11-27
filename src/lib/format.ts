export const EXAM_TYPE_LABEL: Record<string, string> = {
  new_glasses: "Glasses",
  new_contacts: "Contacts",
  renewal: "Renewal",
};

export const STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  submitted: "Waiting for doctor",
  in_review: "Doctor reviewing",
  approved: "Prescription ready",
  referred: "See a doctor in person",
};

export function fmtDate(d: string | null | undefined) {
  return d ? new Date(d).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "—";
}
