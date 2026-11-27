import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { StatusBadge } from "@/components/status-badge";
import { meQuery, reviewQueueQuery } from "@/lib/queries";
import { EXAM_TYPE_LABEL, fmtDate } from "@/lib/format";
import { firstOf } from "@/lib/rx";

export const Route = createFileRoute("/_authenticated/doctor/")({
  head: () => ({ meta: [{ title: "Review queue — ClearSight" }, { name: "description", content: "Exams waiting for doctor review." }, { property: "og:title", content: "Review queue — ClearSight" }, { property: "og:description", content: "ClearSight exams awaiting licensed doctor review." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  loader: async ({ context }) => {
    await Promise.all([context.queryClient.ensureQueryData(meQuery), context.queryClient.ensureQueryData(reviewQueueQuery)]);
  },
  component: Queue,
});

function waited(since: string | null) {
  if (!since) return "—";
  const h = Math.floor((Date.now() - new Date(since).getTime()) / 36e5);
  return h < 1 ? "< 1 h" : h < 48 ? `${h} h` : `${Math.floor(h / 24)} d`;
}

function Queue() {
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: exams } = useSuspenseQuery(reviewQueueQuery);
  if (!me?.roles.includes("doctor")) {
    return <p className="mx-auto max-w-3xl px-4 py-10">This page is for doctors. Ask an admin to add you as a doctor.</p>;
  }
  const open = exams.filter((e) => e.status === "submitted" || e.status === "in_review");
  const done = exams.filter((e) => e.status === "approved" || e.status === "referred").reverse().slice(0, 20);
  const Row = ({ e }: { e: (typeof exams)[number] }) => (
    <li>
      <Link to="/doctor/$examId" params={{ examId: e.id }}
        className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-4 p-4 hover:bg-muted">
        <div className="min-w-0">
          <p className="truncate font-medium">{firstOf(e.profiles)?.full_name || "Unnamed patient"}</p>
          <p className="text-sm text-muted-foreground">
            {EXAM_TYPE_LABEL[e.exam_type]} · {fmtDate(e.submitted_at)}
            {e.flags.length > 0 && <span className="text-destructive"> · {e.flags.length} flag{e.flags.length > 1 ? "s" : ""}</span>}
          </p>
        </div>
        <span className="font-mono text-sm text-muted-foreground">{waited(e.submitted_at)}</span>
        <StatusBadge status={e.status} />
      </Link>
    </li>
  );
  return (
    <main className="mx-auto max-w-4xl space-y-10 px-4 py-10">
      <section>
        <h1 className="mb-4 font-display text-4xl">Review queue</h1>
        {open.length === 0 ? (
          <p className="rounded-2xl border border-dashed bg-card p-8 text-center text-muted-foreground">Nothing waiting. Nice work.</p>
        ) : (
          <ul className="divide-y overflow-hidden rounded-2xl border bg-card">{open.map((e) => <Row key={e.id} e={e} />)}</ul>
        )}
      </section>
      {done.length > 0 && (
        <section>
          <h2 className="mb-4 font-display text-2xl">Recently completed</h2>
          <ul className="divide-y overflow-hidden rounded-2xl border bg-card">{done.map((e) => <Row key={e.id} e={e} />)}</ul>
        </section>
      )}
    </main>
  );
}
