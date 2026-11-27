import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  step: 0,
  signup: vi.fn(),
  save: vi.fn(),
  download: vi.fn(),
  track: vi.fn(),
  me: { id: "patient", roles: ["doctor"], fullName: "Test" },
  exam: { id: "exam", patient_id: "patient", exam_type: "new_glasses", status: "in_review", flags: [], health: {}, results: {}, profiles: null, prescriptions: null, pd_mm: null },
}));
vi.mock("react", async (original) => {
  const react = await original<typeof import("react")>();
  return { ...react, useState: (initial: unknown) => react.useState(initial === 0 ? state.step : initial) };
});
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: Record<string, unknown>) => ({ options, useParams: () => ({ examId: "exam" }) }),
  useNavigate: () => vi.fn(), Link: () => null, notFound: vi.fn(),
}));
vi.mock("@tanstack/react-query", () => ({
  queryOptions: (o: unknown) => o,
  useQuery: () => ({ data: state.me }),
  useSuspenseQuery: (o: { queryKey: string[] }) => ({ data: o.queryKey[0] === "me" ? state.me : state.exam }),
  useQueryClient: () => ({ invalidateQueries: vi.fn().mockResolvedValue(undefined) }),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  auth: { getUser: async () => ({ data: { user: null } }), signUp: state.signup },
  from: () => ({
    insert: () => ({ select: () => ({ single: state.save }) }),
    update: () => ({ eq: state.save }),
  }),
} }));
vi.mock("@/integrations/lovable", () => ({ lovable: { auth: {} } }));
vi.mock("@/hooks/use-face-tracker", () => ({ useFaceTracker: () => ({
  reading: { faceFound: false }, status: "idle", stop: vi.fn(), videoRef: { current: null },
}) }));
vi.mock("@/components/exam/vision-tests", () => ({ AcuityTest: () => null, AstigmatismTest: () => null, ColorTest: () => null, ContrastTest: () => null, DuochromeTest: () => null, NearTest: () => null }));
vi.mock("@/components/exam-questions", () => ({ ExamQuestions: () => null }));
vi.mock("@/components/site-header", () => ({ Logo: () => null }));
vi.mock("@lovable.dev/cloud-auth-js/react", () => ({ LovableMark: () => null }));
vi.mock("@/lib/rx", async (original) => ({ ...await original<typeof import("@/lib/rx")>(), downloadRxPdf: state.download }));

import { Route as Auth } from "@/routes/auth";
import { Route as Wizard } from "@/routes/_authenticated/exam.new";
import { Route as Review } from "@/routes/_authenticated/doctor.$examId";
import { Route as Results } from "@/routes/_authenticated/exam.$examId";
import type { ComponentType } from "react";

function mount(route: { options: { component?: unknown } }) {
  const Component = route.options.component as ComponentType;
  render(<Component />);
}
async function register() {
  mount(Auth);
  fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
  fireEvent.change(screen.getByLabelText("Full legal name"), { target: { value: "Test Patient" } });
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "patient@example.test" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test-password" } });
  fireEvent.submit(screen.getByRole("button", { name: "Create account" }).closest("form") as HTMLFormElement);
  await waitFor(() => expect(state.signup).toHaveBeenCalled());
}
beforeEach(() => {
  state.step = 0;
  state.track.mockReset();
  state.signup.mockReset();
  state.save.mockReset().mockResolvedValue({ data: { id: "exam" }, error: null });
  state.download.mockReset().mockResolvedValue(undefined);
  state.exam.prescriptions = null;
  window.__lovableEvents = { track: state.track };
});
afterEach(() => { cleanup(); delete window.__lovableEvents; });

describe("Privacy-safe action analytics", () => {
  it("counts a newly created patient signup without personal properties", async () => {
    state.signup.mockResolvedValue({ data: { user: { identities: [{}] } }, error: null });
    await register();
    await waitFor(() => expect(state.track).toHaveBeenCalledWith("project.patient_signed_up", {}));
    expect(state.track).toHaveBeenCalledTimes(1);
  });
  it("does not count an existing-email registration", async () => {
    state.signup.mockResolvedValue({ data: { user: { identities: [] } }, error: null });
    await register();
    await screen.findByText("Check your email");
    expect(state.track).not.toHaveBeenCalled();
  });
  it("does not count a failed signup", async () => {
    state.signup.mockResolvedValue({ data: { user: null }, error: new Error("Rejected") });
    await register();
    expect(state.track).not.toHaveBeenCalled();
  });
  it("counts the eligible patient's exam start once", () => {
    mount(Wizard);
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(state.track).toHaveBeenCalledExactlyOnceWith("project.exam_started", {});
  });
  it("does not count a health-stopped exam as started", () => {
    mount(Wizard);
    fireEvent.click(screen.getByLabelText("Sudden loss or dimming of vision"));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(state.track).not.toHaveBeenCalled();
  });
  it("counts the saved exam submission", async () => {
    state.step = 14;
    mount(Wizard);
    fireEvent.click(screen.getByRole("button", { name: "Send to doctor" }));
    await waitFor(() => expect(state.track).toHaveBeenCalledExactlyOnceWith("project.exam_submitted", {}));
  });
  it("does not count a failed exam submission", async () => {
    state.step = 14;
    state.save.mockResolvedValue({ data: null, error: new Error("Failed") });
    mount(Wizard);
    fireEvent.click(screen.getByRole("button", { name: "Send to doctor" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Send to doctor" })).not.toBeDisabled());
    expect(state.track).not.toHaveBeenCalled();
  });
  it("counts a saved doctor review without exposing the decision", async () => {
    mount(Review);
    fireEvent.click(screen.getByRole("button", { name: "Refer in person" }));
    fireEvent.change(screen.getByLabelText("Reason for referral (shown to patient)"), { target: { value: "See your doctor" } });
    fireEvent.click(screen.getByRole("button", { name: "Send referral" }));
    await waitFor(() => expect(state.track).toHaveBeenCalledExactlyOnceWith("project.doctor_review_completed", {}));
  });
  it("does not count a failed doctor review", async () => {
    state.save.mockResolvedValue({ error: new Error("Failed") });
    mount(Review);
    fireEvent.click(screen.getByRole("button", { name: "Refer in person" }));
    fireEvent.change(screen.getByLabelText("Reason for referral (shown to patient)"), { target: { value: "See your doctor" } });
    fireEvent.click(screen.getByRole("button", { name: "Send referral" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Send referral" })).not.toBeDisabled());
    expect(state.track).not.toHaveBeenCalled();
  });
  it("counts a PDF only after saving completes", async () => {
    Object.assign(state.exam, { prescriptions: { kind: "glasses", values: { od: {}, os: {}, pd: "" }, doctor_name: "Doctor", expires_at: "2027-01-01" } });
    let complete: (() => void) | undefined;
    state.download.mockImplementation(() => new Promise<void>((resolve) => { complete = resolve; }));
    mount(Results);
    fireEvent.click(screen.getByRole("button", { name: "PDF" }));
    expect(state.track).not.toHaveBeenCalled();
    complete?.();
    await waitFor(() => expect(state.track).toHaveBeenCalledExactlyOnceWith("project.prescription_downloaded", {}));
  });
});
