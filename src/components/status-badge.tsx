import { Badge } from "@/components/ui/badge";
import { STATUS_LABEL } from "@/lib/format";

export function StatusBadge({ status }: { status: string }) {
  const variant = status === "approved" ? "default" : status === "referred" ? "destructive" : "secondary";
  return <Badge variant={variant}>{STATUS_LABEL[status] ?? status}</Badge>;
}
