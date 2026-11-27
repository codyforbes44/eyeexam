import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { listDoctors, setDoctorRole } from "@/lib/admin.functions";
import { meQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [{ title: "Admin — ClearSight" }, { name: "description", content: "Manage doctors." }, { property: "og:title", content: "Admin — ClearSight" }, { property: "og:description", content: "Manage ClearSight's licensed doctor access." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(meQuery),
  component: Admin,
});

function Admin() {
  const { data: me } = useSuspenseQuery(meQuery);
  if (!me?.roles.includes("admin")) return <p className="mx-auto max-w-3xl px-4 py-10">This page is for admins.</p>;
  return <Doctors />;
}

function Doctors() {
  const qc = useQueryClient();
  const list = useServerFn(listDoctors);
  const setRole = useServerFn(setDoctorRole);
  const [email, setEmail] = useState("");
  const doctors = useQuery({ queryKey: ["doctors"], queryFn: () => list() });
  const mutation = useMutation({
    mutationFn: (v: { email: string; grant: boolean }) => setRole({ data: v }),
    onSuccess: (res, v) => {
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(v.grant ? "Doctor added" : "Doctor removed");
      setEmail("");
      void qc.invalidateQueries({ queryKey: ["doctors"] });
    },
    onError: () => toast.error("Something went wrong."),
  });
  return (
    <main className="mx-auto max-w-2xl space-y-8 px-4 py-10">
      <div>
        <h1 className="font-display text-4xl">Doctors</h1>
        <p className="text-muted-foreground">Only licensed eye doctors should be added. They must sign up first.</p>
      </div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); mutation.mutate({ email, grant: true }); }}>
        <Input type="email" required aria-label="Doctor's email" placeholder="doctor@clinic.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Button type="submit" disabled={mutation.isPending}>Add doctor</Button>
      </form>
      <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
        {doctors.isLoading && <li className="p-4 text-muted-foreground">Loading…</li>}
        {doctors.data?.length === 0 && <li className="p-4 text-muted-foreground">No doctors yet.</li>}
        {doctors.data?.map((d) => (
          <li key={d.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 p-4">
            <span className="truncate">{d.email}</span>
            <Button variant="ghost" size="sm" onClick={() => mutation.mutate({ email: d.email, grant: false })}>Remove</Button>
          </li>
        ))}
      </ul>
    </main>
  );
}
