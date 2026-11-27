import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/status-badge";
import { meQuery, myExamsQuery } from "@/lib/queries";
import { EXAM_TYPE_LABEL, fmtDate } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "My exams — ClearSight" }, { name: "description", content: "Your eye exams and prescriptions." }, { property: "og:title", content: "My exams — ClearSight" }, { property: "og:description", content: "Your ClearSight eye exams and doctor-signed prescriptions." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  loader: async ({ context }) => {
    const me = await context.queryClient.ensureQueryData(meQuery);
    if (me) await context.queryClient.ensureQueryData(myExamsQuery(me.id));
  },
  component: Dashboard,
});

function Dashboard() {
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: exams } = useSuspenseQuery(myExamsQuery(me?.id ?? ""));
  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <div className="mb-8 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">Welcome{me?.fullName ? `, ${me.fullName}` : ""}</p>
          <h1 className="font-display text-4xl">My exams</h1>
        </div>
        <Button asChild>
          <Link to="/exam/new"><Plus /> Start an exam</Link>
        </Button>
      </div>
      {me && (!me.fullName || !me.dateOfBirth) && <ProfileCard userId={me.id} name={me.fullName} dob={me.dateOfBirth} />}
      {exams.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card p-10 text-center">
          <p className="font-display text-2xl">No exams yet</p>
          <p className="mt-2 text-muted-foreground">
            The exam takes about 15 minutes. You'll need a webcam, a bank or ID card, and a well-lit room.
          </p>
        </div>
      ) : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
          {exams.map((e) => (
            <li key={e.id}>
              <Link
                to="/exam/$examId"
                params={{ examId: e.id }}
                className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-4 p-4 hover:bg-muted"
              >
                <div className="min-w-0">
                  <p className="font-medium">{EXAM_TYPE_LABEL[e.exam_type]}</p>
                  <p className="text-sm text-muted-foreground">Submitted {fmtDate(e.submitted_at ?? e.created_at)}</p>
                </div>
                <StatusBadge status={e.status} />
                <ChevronRight className="size-4 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

function ProfileCard({ userId, name, dob }: { userId: string; name: string; dob: string | null }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ name, dob: dob ?? "" });
  const [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.from("profiles").update({ full_name: form.name.trim(), date_of_birth: form.dob }).eq("id", userId);
    setBusy(false);
    if (error) {
      toast.error("Couldn't save your details.");
      return;
    }
    toast.success("Saved");
    void qc.invalidateQueries({ queryKey: ["me"] });
  }
  return (
    <form onSubmit={(e) => void save(e)} className="mb-8 space-y-4 rounded-2xl border bg-card p-5">
      <p className="font-medium">Your name and date of birth appear on your prescription.</p>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_200px_auto] sm:items-end">
        <div className="space-y-1">
          <Label htmlFor="pname">Full legal name</Label>
          <Input id="pname" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="pdob">Date of birth</Label>
          <Input id="pdob" type="date" required value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} />
        </div>
        <Button type="submit" disabled={busy}>Save</Button>
      </div>
    </form>
  );
}
