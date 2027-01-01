import type { RequestStatus } from "@/src/lib/request-handlers/receptionistsMgt";

const STYLE: Record<RequestStatus, { label: string; className: string }> = {
    PENDING: { label: "Waiting", className: "bg-amber-50 text-amber-700 border-amber-200" },
    APPLYING: { label: "Applying", className: "bg-blue-50 text-blue-700 border-blue-200" },
    APPROVED: { label: "Approved", className: "bg-teal-50 text-teal-700 border-teal-200" },
    DECLINED: { label: "Declined", className: "bg-red-50 text-red-700 border-red-200" },
    FAILED: { label: "Could not apply", className: "bg-red-50 text-red-700 border-red-200" },
    LAPSED: { label: "Lapsed", className: "bg-gray-100 text-gray-600 border-gray-200" },
    WITHDRAWN: { label: "Withdrawn", className: "bg-gray-100 text-gray-600 border-gray-200" },
};

export function RequestStatusBadge({ status }: { status: RequestStatus }) {
    const s = STYLE[status] ?? STYLE.PENDING;
    return (
        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${s.className}`}>
            {s.label}
        </span>
    );
}
