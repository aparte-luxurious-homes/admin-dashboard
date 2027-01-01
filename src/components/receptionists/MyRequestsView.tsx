"use client";

import { useState } from "react";
import { toast } from "react-hot-toast";
import { formatDistanceToNowStrict, parseISO } from "date-fns";

import { getApiErrorMessage } from "@/src/lib/apiError";
import {
    GetMyChangeRequests,
    RequestStatus,
    ResubmitChange,
    WithdrawChange,
} from "@/src/lib/request-handlers/receptionistsMgt";
import { secondaryButton } from "@/src/components/links/my-link/shared";
import { RequestStatusBadge } from "./RequestStatusBadge";

const FILTERS: { key: RequestStatus | ""; label: string }[] = [
    { key: "", label: "All" },
    { key: "PENDING", label: "Waiting" },
    { key: "APPROVED", label: "Approved" },
    { key: "DECLINED", label: "Declined" },
    { key: "LAPSED", label: "Lapsed" },
];

/** A receptionist's own changes and where each one stands. */
export default function MyRequestsView() {
    const [status, setStatus] = useState<RequestStatus | "">("");
    const [page, setPage] = useState(1);
    const { requests, isLoading } = GetMyChangeRequests({ status, page });
    const withdraw = WithdrawChange();
    const resubmit = ResubmitChange();

    const onWithdraw = async (id: string) => {
        try {
            await withdraw.mutateAsync(id);
            toast.success("Withdrawn.");
        } catch (error) {
            toast.error(getApiErrorMessage(error, "Could not withdraw it."));
        }
    };

    const onResubmit = async (id: string) => {
        try {
            await resubmit.mutateAsync(id);
            toast.success("Sent to the owner again.");
        } catch (error) {
            toast.error(getApiErrorMessage(error, "Could not send it again."));
        }
    };

    return (
        <div className="w-full space-y-5 p-4 sm:p-6">
            <div>
                <h1 className="text-xl font-semibold text-gray-900">My change requests</h1>
                <p className="mt-1 text-sm text-gray-500 max-w-2xl">
                    Price, listing, unit and property changes you made go to the owner first. They apply once the
                    owner approves them. Anything not answered within 48 hours lapses, and you can send it again.
                </p>
            </div>

            <div className="flex flex-wrap gap-2">
                {FILTERS.map((f) => (
                    <button
                        key={f.key || "all"}
                        type="button"
                        onClick={() => {
                            setStatus(f.key);
                            setPage(1);
                        }}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
                            status === f.key ? "bg-primary text-white border-primary" : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
                        }`}
                    >
                        {f.label}
                    </button>
                ))}
            </div>

            {isLoading ? (
                <div className="h-32 animate-pulse rounded-xl bg-gray-100" />
            ) : !requests || requests.items.length === 0 ? (
                <div className="rounded-xl border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-500">
                    No change requests.
                </div>
            ) : (
                <div className="divide-y rounded-xl border border-gray-200 bg-white">
                    {requests.items.map((r) => (
                        <div key={r.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
                            <div className="min-w-0">
                                <p className="text-sm font-medium text-gray-900">{r.summary}</p>
                                <p className="mt-0.5 text-xs text-gray-500">
                                    {r.property_name}
                                    {r.created_at ? ` · ${formatDistanceToNowStrict(parseISO(r.created_at), { addSuffix: true })}` : ""}
                                    {r.decision_note ? ` · Owner's note: ${r.decision_note}` : ""}
                                </p>
                            </div>
                            <div className="flex items-center gap-2">
                                <RequestStatusBadge status={r.status} />
                                {r.status === "PENDING" && r.target_type !== "PROPERTY_CREATE" && (
                                    <button type="button" className={secondaryButton} onClick={() => onWithdraw(r.id)} disabled={withdraw.isPending}>
                                        Withdraw
                                    </button>
                                )}
                                {r.status === "LAPSED" && r.target_type !== "MEDIA_ADD" && (
                                    <button type="button" className={secondaryButton} onClick={() => onResubmit(r.id)} disabled={resubmit.isPending}>
                                        Send again
                                    </button>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {requests && requests.pages > 1 && (
                <div className="flex items-center justify-end gap-2 text-sm">
                    <button type="button" className={secondaryButton} disabled={page <= 1} onClick={() => setPage(page - 1)}>
                        Previous
                    </button>
                    <span className="text-gray-500">
                        Page {page} of {requests.pages}
                    </span>
                    <button type="button" className={secondaryButton} disabled={page >= requests.pages} onClick={() => setPage(page + 1)}>
                        Next
                    </button>
                </div>
            )}
        </div>
    );
}
