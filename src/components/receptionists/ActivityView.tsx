"use client";

import { useState } from "react";
import { format, parseISO } from "date-fns";

import { GetReceptionistActivity, GetReceptionists } from "@/src/lib/request-handlers/receptionistsMgt";
import { secondaryButton } from "@/src/components/links/my-link/shared";

/** Every receptionist action on the owner's properties: who, what, when,
 * where (PRD 8.3). Kept after a receptionist is removed. */
export default function ActivityView() {
    const [receptionistId, setReceptionistId] = useState("");
    const [page, setPage] = useState(1);
    const { list } = GetReceptionists();
    const { activity, isLoading } = GetReceptionistActivity({
        receptionistId: receptionistId || undefined,
        page,
    });

    return (
        <div className="w-full space-y-5 p-4 sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="text-xl font-semibold text-gray-900">Activity</h1>
                    <p className="mt-1 text-sm text-gray-500">Everything your receptionists did, newest first.</p>
                </div>
                <select
                    value={receptionistId}
                    onChange={(e) => {
                        setReceptionistId(e.target.value);
                        setPage(1);
                    }}
                    className="h-10 px-3 border border-gray-300 rounded-lg text-sm bg-white"
                >
                    <option value="">All receptionists</option>
                    {(list?.items ?? []).map((r) => (
                        <option key={r.id} value={r.id}>
                            {r.name}
                        </option>
                    ))}
                </select>
            </div>

            {isLoading ? (
                <div className="h-40 animate-pulse rounded-xl bg-gray-100" />
            ) : !activity || activity.items.length === 0 ? (
                <div className="rounded-xl border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-500">
                    Nothing yet. Bookings, check-ins, calendar changes and approvals will show here.
                </div>
            ) : (
                <ol className="divide-y rounded-xl border border-gray-200 bg-white">
                    {activity.items.map((a) => (
                        <li key={a.id} className="p-4">
                            <p className="text-sm text-gray-900">{a.summary}</p>
                            <p className="mt-0.5 text-xs text-gray-500">
                                {a.created_at ? format(parseISO(a.created_at), "d MMM yyyy, HH:mm") : ""}
                                {a.property_name ? ` · ${a.property_name}` : ""}
                                {a.by_owner ? " · by you" : a.receptionist_name ? ` · ${a.receptionist_name}` : ""}
                            </p>
                            {a.details?.before && a.details?.after && (
                                <p className="mt-1 text-xs text-gray-500">
                                    Was: {(a.details.before.permissions ?? []).length} permission(s),{" "}
                                    {(a.details.before.property_ids ?? []).length} propert
                                    {(a.details.before.property_ids ?? []).length === 1 ? "y" : "ies"}. Now:{" "}
                                    {(a.details.after.permissions ?? []).length} permission(s),{" "}
                                    {(a.details.after.property_ids ?? []).length} propert
                                    {(a.details.after.property_ids ?? []).length === 1 ? "y" : "ies"}.
                                </p>
                            )}
                        </li>
                    ))}
                </ol>
            )}

            {activity && activity.pages > 1 && (
                <div className="flex items-center justify-end gap-2 text-sm">
                    <button type="button" className={secondaryButton} disabled={page <= 1} onClick={() => setPage(page - 1)}>
                        Previous
                    </button>
                    <span className="text-gray-500">
                        Page {page} of {activity.pages}
                    </span>
                    <button type="button" className={secondaryButton} disabled={page >= activity.pages} onClick={() => setPage(page + 1)}>
                        Next
                    </button>
                </div>
            )}
        </div>
    );
}
