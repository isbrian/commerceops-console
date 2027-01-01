import { Badge, type BadgeTone } from "@commerceops/ui";
import { ORDER_STATUS_LABEL, type OrderStatus } from "@commerceops/api-client";

const TONES: Record<OrderStatus, BadgeTone> = {
  pending: "amber",
  paid: "blue",
  picking: "violet",
  shipped: "emerald",
  cancelled: "slate",
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <Badge tone={TONES[status]}>{ORDER_STATUS_LABEL[status]}</Badge>;
}
