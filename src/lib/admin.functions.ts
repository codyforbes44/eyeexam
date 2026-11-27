import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAdmin } from "./admin.server";

export const listDoctors = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: roles } = await supabaseAdmin.from("user_roles").select("user_id").eq("role", "doctor");
    const ids = new Set((roles ?? []).map((r) => r.user_id));
    if (ids.size === 0) return [];
    const { data } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
    return data.users.filter((u) => ids.has(u.id)).map((u) => ({ id: u.id, email: u.email ?? "" }));
  });

export const setDoctorRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ email: z.string().trim().email().max(255), grant: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: list } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
    const user = list.users.find((u) => u.email?.toLowerCase() === data.email.toLowerCase());
    if (!user) return { ok: false as const, error: "No account with that email. Ask them to sign up first." };
    if (data.grant) {
      const { error } = await supabaseAdmin.from("user_roles").upsert(
        { user_id: user.id, role: "doctor" }, { onConflict: "user_id,role", ignoreDuplicates: true });
      if (error) throw new Error("Couldn't add the doctor role.");
    } else {
      await supabaseAdmin.from("user_roles").delete().eq("user_id", user.id).eq("role", "doctor");
    }
    return { ok: true as const };
  });
