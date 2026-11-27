import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type AppRole = "patient" | "doctor" | "admin";

export const meQuery = queryOptions({
  queryKey: ["me"],
  queryFn: async () => {
    const { data: u } = await supabase.auth.getUser();
    const user = u.user;
    if (!user) return null;
    const [{ data: roles }, { data: profile }] = await Promise.all([
      supabase.from("user_roles").select("role").eq("user_id", user.id),
      supabase.from("profiles").select("full_name, date_of_birth").eq("id", user.id).maybeSingle(),
    ]);
    return {
      id: user.id,
      email: user.email ?? "",
      roles: (roles ?? []).map((r) => r.role as AppRole),
      fullName: profile?.full_name ?? "",
      dateOfBirth: profile?.date_of_birth ?? null,
    };
  },
});

export const myExamsQuery = (userId: string) =>
  queryOptions({
    queryKey: ["exams", "mine", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exams")
        .select("id, exam_type, status, created_at, submitted_at")
        .eq("patient_id", userId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

export const reviewQueueQuery = queryOptions({
  queryKey: ["exams", "queue"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("exams")
      .select("id, exam_type, status, submitted_at, flags, patient_id, profiles(full_name)")
      .in("status", ["submitted", "in_review", "approved", "referred"])
      .order("submitted_at", { ascending: true });
    if (error) throw error;
    return data;
  },
});

export const examQuery = (examId: string) =>
  queryOptions({
    queryKey: ["exam", examId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exams")
        .select("*, profiles(full_name, date_of_birth), prescriptions(*)")
        .eq("id", examId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
