import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { meQuery } from "@/lib/queries";

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2 font-display text-xl">
      <span className="flex size-8 items-center justify-center rounded-full bg-primary text-primary-foreground">
        <Eye className="size-4" />
      </span>
      ClearSight
    </Link>
  );
}

export function SiteHeader() {
  const { data: me } = useQuery(meQuery);
  const qc = useQueryClient();
  const navigate = useNavigate();
  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }
  return (
    <header className="border-b bg-background/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <Logo />
        <nav className="flex items-center gap-1 text-sm">
          {me ? (
            <>
              <Button asChild variant="ghost" size="sm"><Link to="/dashboard">My exams</Link></Button>
              {me.roles.includes("doctor") && (
                <Button asChild variant="ghost" size="sm"><Link to="/doctor">Review queue</Link></Button>
              )}
              {me.roles.includes("admin") && (
                <Button asChild variant="ghost" size="sm"><Link to="/admin">Admin</Link></Button>
              )}
              <Button variant="outline" size="sm" onClick={() => void signOut()}>Sign out</Button>
            </>
          ) : (
            <Button asChild size="sm"><Link to="/auth">Sign in</Link></Button>
          )}
        </nav>
      </div>
    </header>
  );
}
