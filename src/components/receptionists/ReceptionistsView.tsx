"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "react-hot-toast";
import { Icon } from "@iconify/react";

import { useAuth } from "@/src/hooks/useAuth";
import { UserRole } from "@/src/lib/enums";
import { getApiErrorMessage } from "@/src/lib/apiError";
import { PAGE_ROUTES } from "@/src/lib/routes/page_routes";
import { GetAllProperties } from "@/src/lib/request-handlers/propertyMgt";
import {
    GetApprovals,
    GetReceptionists,
    Receptionist,
    RemoveReceptionist,
    ResendReceptionistInvite,
    SetReceptionistPaused,
} from "@/src/lib/request-handlers/receptionistsMgt";
import { primaryButton, secondaryButton } from "@/src/components/links/my-link/shared";
import ReceptionistForm from "./ReceptionistForm";

const STATUS_STYLE: Record<Receptionist["status"], { label: string; className: string }> = {
    ACTIVE: { label: "Active", className: "bg-teal-50 text-teal-700 border-teal-200" },
    INVITED: { label: "Invited", className: "bg-blue-50 text-blue-700 border-blue-200" },
    PAUSED: { label: "Paused", className: "bg-amber-50 text-amber-700 border-amber-200" },
};

/** The owner's front desk: who has access, to what, and the off switches. */
export default function ReceptionistsView() {
    const { user } = useAuth();
    const { list, isLoading, isError, refetch } = GetReceptionists();
    const { approvals } = GetApprovals({ status: "PENDING", page: 1, size: 1 });
    const { data: propertiesResp } = GetAllProperties(1, 100, "", UserRole.OWNER, user?.id);
    const properties = ((propertiesResp as any)?.data?.data?.data?.data ?? []).map((p: any) => ({
        id: String(p.id),
        name: p.name,
    }));

    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] = useState<Receptionist | null>(null);
    const [shareLink, setShareLink] = useState<Receptionist | null>(null);

    const pause = SetReceptionistPaused();
    const resend = ResendReceptionistInvite();
    const remove = RemoveReceptionist();

    const openAdd = () => {
        setEditing(null);
        setFormOpen(true);
    };

    const onPause = async (r: Receptionist, paused: boolean) => {
        try {
            await pause.mutateAsync({ id: r.id, paused });
            toast.success(paused ? `${r.name} is paused. They lose access straight away.` : `${r.name} can work again.`);
        } catch (error) {
            toast.error(getApiErrorMessage(error, "Could not change their access."));
        }
    };

    const onResend = async (r: Receptionist) => {
        try {
            const sent = await resend.mutateAsync(r.id);
            setShareLink(sent);
        } catch (error) {
            toast.error(getApiErrorMessage(error, "Could not send the invitation again."));
        }
    };

    const onRemove = async (r: Receptionist) => {
        if (!window.confirm(`Remove ${r.name}? They lose access straight away. Bookings they made stay.`)) return;
        try {
            await remove.mutateAsync(r.id);
            toast.success(`${r.name} is removed.`);
        } catch (error) {
            toast.error(getApiErrorMessage(error, "Could not remove them."));
        }
    };

    return (
        <div className="w-full space-y-5 p-4 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h1 className="text-xl font-semibold text-gray-900">Receptionists</h1>
                    <p className="mt-1 text-sm text-gray-500 max-w-2xl">
                        Let someone run bookings for you without sharing your password. Each receptionist has their
                        own login and can do only what you switch on, on the properties you choose.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={openAdd}
                    disabled={!list || list.remaining <= 0}
                    className={primaryButton}
                    title={list && list.remaining <= 0 ? `You can have up to ${list.limit} receptionists.` : ""}
                >
                    <Icon icon="solar:user-plus-linear" width={18} />
                    Add a receptionist
                </button>
            </div>

            {(approvals?.pending_total ?? 0) > 0 && (
                <Link
                    href={PAGE_ROUTES.dashboard.receptionists.approvals}
                    className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 hover:bg-amber-100"
                >
                    <span>
                        <strong>{approvals!.pending_total}</strong> change{approvals!.pending_total === 1 ? "" : "s"}{" "}
                        waiting for your approval. Each lapses after 48 hours.
                    </span>
                    <Icon icon="solar:alt-arrow-right-linear" width={18} />
                </Link>
            )}

            {isLoading ? (
                <div className="space-y-3">
                    {[0, 1].map((i) => (
                        <div key={i} className="h-24 animate-pulse rounded-xl bg-gray-100" />
                    ))}
                </div>
            ) : isError || !list ? (
                <div className="rounded-xl border border-gray-200 bg-white p-5 text-sm text-gray-700">
                    Your receptionists could not be loaded just now.
                    <button type="button" onClick={() => refetch()} className={`${secondaryButton} ml-3`}>
                        Try again
                    </button>
                </div>
            ) : list.items.length === 0 ? (
                <div className="rounded-xl border border-dashed border-gray-300 bg-white p-8 text-center">
                    <Icon icon="solar:users-group-rounded-linear" width={36} className="mx-auto text-gray-400" />
                    <p className="mt-3 font-medium text-gray-900">No receptionists yet</p>
                    <p className="mt-1 text-sm text-gray-500">
                        Add one to take walk-ins, answer booking requests and check guests in while you are away.
                    </p>
                    <button type="button" onClick={openAdd} className={`${primaryButton} mt-4`}>
                        Add your first receptionist
                    </button>
                </div>
            ) : (
                <div className="space-y-3">
                    {list.items.map((r) => {
                        const status = STATUS_STYLE[r.status];
                        const labels = list.catalogue
                            .filter((p) => r.permissions.includes(p.key))
                            .map((p) => p.label);
                        return (
                            <div key={r.id} className="rounded-xl border border-gray-200 bg-white p-4 sm:p-5">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                            <p className="font-semibold text-gray-900">{r.name}</p>
                                            <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${status.className}`}>
                                                {status.label}
                                            </span>
                                            {(r.pending_requests ?? 0) > 0 && (
                                                <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                                                    {r.pending_requests} waiting
                                                </span>
                                            )}
                                        </div>
                                        <p className="mt-0.5 text-xs text-gray-500">
                                            {[r.phone, r.email].filter(Boolean).join(" · ")}
                                        </p>
                                        <p className="mt-2 text-sm text-gray-700">
                                            <span className="text-gray-500">Properties: </span>
                                            {r.properties.map((p) => p.name).join(", ") || "None"}
                                        </p>
                                        <p className="mt-1 text-sm text-gray-700">
                                            <span className="text-gray-500">Can: </span>
                                            {labels.length ? labels.join(", ") : "View bookings and the calendar only"}
                                        </p>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        <button
                                            type="button"
                                            className={secondaryButton}
                                            onClick={() => {
                                                setEditing(r);
                                                setFormOpen(true);
                                            }}
                                        >
                                            Edit access
                                        </button>
                                        {r.status === "INVITED" && (
                                            <button type="button" className={secondaryButton} onClick={() => onResend(r)} disabled={resend.isPending}>
                                                Send invitation again
                                            </button>
                                        )}
                                        {r.status === "ACTIVE" && (
                                            <button type="button" className={secondaryButton} onClick={() => onPause(r, true)} disabled={pause.isPending}>
                                                Pause
                                            </button>
                                        )}
                                        {r.status === "PAUSED" && (
                                            <button type="button" className={secondaryButton} onClick={() => onPause(r, false)} disabled={pause.isPending}>
                                                Resume
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => onRemove(r)}
                                            disabled={remove.isPending}
                                            className="inline-flex items-center justify-center px-4 py-2 border border-red-200 text-red-600 hover:bg-red-50 text-sm font-medium rounded-lg"
                                        >
                                            Remove
                                        </button>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                    <p className="text-xs text-gray-500">
                        {list.items.length} of {list.limit} receptionists. Free.
                    </p>
                </div>
            )}

            {formOpen && list && (
                <ReceptionistForm
                    key={editing?.id ?? "new"}
                    open={formOpen}
                    onClose={() => setFormOpen(false)}
                    list={list}
                    properties={properties}
                    editing={editing}
                    onInvited={(created) => setShareLink(created)}
                />
            )}

            {shareLink?.invite_url && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setShareLink(null)}>
                    <div className="w-full max-w-md rounded-xl bg-white p-5" onClick={(e) => e.stopPropagation()}>
                        <p className="font-semibold text-gray-900">Invitation for {shareLink.name}</p>
                        <p className="mt-1 text-sm text-gray-600">
                            {shareLink.invite_sms_sent ? "We texted them the link" : "The text message did not go through"}
                            {shareLink.invite_email_sent ? " and emailed it." : "."} You can also send this link
                            yourself, for example on WhatsApp. It works for 7 days, and only with the code we text to
                            their phone.
                        </p>
                        <div className="mt-3 flex gap-2">
                            <input readOnly value={shareLink.invite_url} className="flex-1 h-10 px-3 text-xs border border-gray-300 rounded-lg bg-gray-50" />
                            <button
                                type="button"
                                className={primaryButton}
                                onClick={async () => {
                                    await navigator.clipboard.writeText(shareLink.invite_url!);
                                    toast.success("Link copied");
                                }}
                            >
                                Copy
                            </button>
                        </div>
                        <div className="mt-4 flex justify-end">
                            <button type="button" className={secondaryButton} onClick={() => setShareLink(null)}>
                                Done
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
