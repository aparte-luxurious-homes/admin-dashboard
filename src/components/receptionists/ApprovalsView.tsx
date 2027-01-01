"use client";

import { useState } from "react";
import { toast } from "react-hot-toast";
import { formatDistanceToNowStrict, parseISO } from "date-fns";

import { getApiErrorMessage } from "@/src/lib/apiError";
import {
    ApproveChange,
    ChangeRequest,
    DeclineChange,
    GetApproval,
    GetApprovals,
    RequestStatus,
} from "@/src/lib/request-handlers/receptionistsMgt";
import { primaryButton, secondaryButton } from "@/src/components/links/my-link/shared";
import CustomModal from "@/src/components/ui/CustomModal";
import ChangeDetails from "./ChangeDetails";
import { RequestStatusBadge } from "./RequestStatusBadge";

const FILTERS: { key: RequestStatus | ""; label: string }[] = [
    { key: "PENDING", label: "Waiting" },
    { key: "APPROVED", label: "Approved" },
    { key: "DECLINED", label: "Declined" },
    { key: "LAPSED", label: "Lapsed" },
    { key: "", label: "All" },
];

/** Changes receptionists made that wait for the owner (PRD 8.2). */
export default function ApprovalsView() {
    const [status, setStatus] = useState<RequestStatus | "">("PENDING");
    const [page, setPage] = useState(1);
    const [openId, setOpenId] = useState<string | null>(null);
    const { approvals, isLoading } = GetApprovals({ status, page });

    return (
        <div className="w-full space-y-5 p-4 sm:p-6">
            <div>
                <h1 className="text-xl font-semibold text-gray-900">Approvals</h1>
                <p className="mt-1 text-sm text-gray-500 max-w-2xl">
                    Price, listing, unit and property changes your receptionists made. Nothing goes live until you
                    approve it. A change you do not answer within 48 hours lapses.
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
                        {f.key === "PENDING" && approvals?.pending_total ? ` (${approvals.pending_total})` : ""}
                    </button>
                ))}
            </div>

            {isLoading ? (
                <div className="h-32 animate-pulse rounded-xl bg-gray-100" />
            ) : !approvals || approvals.items.length === 0 ? (
                <div className="rounded-xl border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-500">
                    {status === "PENDING" ? "Nothing is waiting for you." : "No changes here."}
                </div>
            ) : (
                <div className="divide-y rounded-xl border border-gray-200 bg-white">
                    {approvals.items.map((r) => (
                        <button
                            key={r.id}
                            type="button"
                            onClick={() => setOpenId(r.id)}
                            className="flex w-full items-start justify-between gap-3 p-4 text-left hover:bg-gray-50"
                        >
                            <div className="min-w-0">
                                <p className="text-sm font-medium text-gray-900">{r.summary}</p>
                                <p className="mt-0.5 text-xs text-gray-500">
                                    {r.property_name} · {r.created_at ? formatDistanceToNowStrict(parseISO(r.created_at), { addSuffix: true }) : ""}
                                    {r.status === "PENDING" && r.expires_at
                                        ? ` · lapses ${formatDistanceToNowStrict(parseISO(r.expires_at), { addSuffix: true })}`
                                        : ""}
                                </p>
                            </div>
                            <RequestStatusBadge status={r.status} />
                        </button>
                    ))}
                </div>
            )}

            {approvals && approvals.pages > 1 && (
                <div className="flex items-center justify-end gap-2 text-sm">
                    <button type="button" className={secondaryButton} disabled={page <= 1} onClick={() => setPage(page - 1)}>
                        Previous
                    </button>
                    <span className="text-gray-500">
                        Page {page} of {approvals.pages}
                    </span>
                    <button type="button" className={secondaryButton} disabled={page >= approvals.pages} onClick={() => setPage(page + 1)}>
                        Next
                    </button>
                </div>
            )}

            {openId && <ApprovalDialog id={openId} onClose={() => setOpenId(null)} />}
        </div>
    );
}

function ApprovalDialog({ id, onClose }: { id: string; onClose: () => void }) {
    const { approval, isLoading } = GetApproval(id);
    const approve = ApproveChange();
    const decline = DeclineChange();
    const [note, setNote] = useState("");

    const onApprove = async () => {
        try {
            const result: ChangeRequest = await approve.mutateAsync(id);
            if (result.status === "FAILED") {
                toast.error(`Approved, but it could not be applied: ${result.apply_error ?? "unknown error"}`);
            } else {
                toast.success("Approved. The change is live.");
            }
            onClose();
        } catch (error) {
            toast.error(getApiErrorMessage(error, "Could not approve the change."));
        }
    };

    const onDecline = async () => {
        try {
            await decline.mutateAsync({ id, note });
            toast.success("Declined. Nothing was changed.");
            onClose();
        } catch (error) {
            toast.error(getApiErrorMessage(error, "Could not decline the change."));
        }
    };

    return (
        <CustomModal isOpen onClose={onClose} title="Review the change">
            {isLoading || !approval ? (
                <div className="h-32 animate-pulse rounded-lg bg-gray-100" />
            ) : (
                <div className="space-y-4 text-sm">
                    <div>
                        <p className="font-medium text-gray-900">{approval.summary}</p>
                        <p className="mt-0.5 text-xs text-gray-500">
                            By {approval.receptionist_name} · {approval.property_name}
                        </p>
                    </div>
                    <ChangeDetails request={approval} />
                    {(approval.changed_since_request ?? []).length > 0 && (
                        <p className="rounded-lg bg-amber-50 border border-amber-200 p-2.5 text-xs text-amber-800">
                            Some of these values changed after the request was made. Check the &quot;Now&quot; column
                            before approving.
                        </p>
                    )}
                    {approval.status === "PENDING" ? (
                        <>
                            <label className="block">
                                <span className="text-xs font-semibold text-gray-600">Note to the receptionist (optional)</span>
                                <textarea
                                    value={note}
                                    onChange={(e) => setNote(e.target.value)}
                                    rows={2}
                                    className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/20 outline-none"
                                    placeholder="Why, if you decline"
                                />
                            </label>
                            <div className="flex justify-end gap-2">
                                <button type="button" className={secondaryButton} onClick={onDecline} disabled={decline.isPending || approve.isPending}>
                                    {decline.isPending ? "Declining..." : "Decline"}
                                </button>
                                <button type="button" className={primaryButton} onClick={onApprove} disabled={approve.isPending || decline.isPending}>
                                    {approve.isPending ? "Applying..." : "Approve"}
                                </button>
                            </div>
                        </>
                    ) : (
                        <div className="flex items-center justify-between">
                            <RequestStatusBadge status={approval.status} />
                            {approval.decision_note && <p className="text-xs text-gray-500">Note: {approval.decision_note}</p>}
                            {approval.apply_error && <p className="text-xs text-red-600">{approval.apply_error}</p>}
                        </div>
                    )}
                </div>
            )}
        </CustomModal>
    );
}
