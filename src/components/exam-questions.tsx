import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, MessageCircle, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { askExamQuestion } from "@/lib/exam-questions.functions";
import type { QuestionMessage } from "@/lib/exam-questions";

export function ExamQuestions({ examId }: { examId: string }) {
  const ask = useServerFn(askExamQuestion);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<QuestionMessage[]>([]);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const content = question.trim();
    if (!content || busy || !consent) return;
    setBusy(true);
    setError(null);
    try {
      const result = await ask({ data: { examId, question: content, consent: true, history: messages.slice(-8) } });
      if (result.error || !result.answer) {
        setError(result.error ?? "No explanation was received.");
        return;
      }
      setMessages((previous) => [...previous, { role: "user", content }, { role: "assistant", content: result.answer ?? "" }]);
      setQuestion("");
    } catch {
      setError("Couldn't receive an explanation. Your question has been kept; check your connection or sign in again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-5 border-t pt-8" aria-labelledby="exam-questions-title">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="exam-questions-title" className="flex items-center gap-2 font-display text-2xl"><MessageCircle className="size-5 text-primary" /> Questions about your results</h2>
          <p className="mt-2 text-sm text-muted-foreground">AI explanations are not medical advice or messages from your doctor. Follow your doctor's recommendations.</p>
        </div>
        {messages.length > 0 && <Button variant="ghost" size="icon" title="Clear conversation" aria-label="Clear conversation" disabled={busy} onClick={() => { setMessages([]); setError(null); }}><Trash2 /></Button>}
      </div>
      <div className="flex items-start gap-3">
        <Checkbox id="ai-consent" checked={consent} disabled={busy} onCheckedChange={(value) => setConsent(value === true)} />
        <Label htmlFor="ai-consent" className="block text-sm font-normal leading-relaxed">I agree to send my recorded measurements, doctor's note, signed prescription and questions to AI Gateway for an explanation. No camera images or uploaded files are sent. Avoid including identifying details in questions. This conversation is not saved to my medical record.</Label>
      </div>
      {messages.length > 0 && <ol className="space-y-4" aria-label="Exam questions and AI explanations">{messages.map((message, index) => (
        <li key={index} className={`border-l-2 pl-4 ${message.role === "user" ? "border-border" : "border-primary"}`}>
          <p className="mb-1 text-xs font-semibold text-muted-foreground">{message.role === "user" ? "You" : "AI explanation"}</p>
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{message.content}</p>
        </li>
      ))}</ol>}
      <form onSubmit={(event) => void submit(event)} className="space-y-3">
        <Label htmlFor="exam-question">Your question</Label>
        <Textarea id="exam-question" placeholder="What does my pupil distance mean?" value={question} maxLength={2000} disabled={busy} onChange={(event) => setQuestion(event.target.value)} className="min-h-24" />
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">{question.length} / 2,000</p>
          <Button type="submit" disabled={!consent || !question.trim() || busy}>{busy ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : <Send />} {busy ? "Preparing explanation…" : "Ask about results"}</Button>
        </div>
      </form>
      <div aria-live="polite" role="status">{busy && <p className="text-sm text-muted-foreground">Reading your recorded results…</p>}</div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <p className="text-xs text-muted-foreground">Sudden vision loss, severe eye pain, new flashes or floaters, or a curtain over your vision need urgent in-person eye care.</p>
    </section>
  );
}