import type { CardStatus } from "@/src/lib/request-handlers/idCardMgt";

const STYLES: Record<CardStatus, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-700 border-emerald-200",
  REVOKED: "bg-red-50 text-red-700 border-red-200",
  SUSPENDED: "bg-amber-50 text-amber-700 border-amber-200",
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
  EXPIRED: "bg-gray-100 text-gray-700 border-gray-200",
};

/** FR-9: the card's current status, as the server reports it. */
export default function CardStatusBadge({ status, label }: { status: CardStatus; label: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-semibold ${
        STYLES[status] ?? STYLES.PENDING
      }`}
    >
      {label}
    </span>
  );
}
