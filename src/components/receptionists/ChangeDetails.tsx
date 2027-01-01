"use client";

import Link from "next/link";

import { PAGE_ROUTES } from "@/src/lib/routes/page_routes";
import type { ChangeRequest } from "@/src/lib/request-handlers/receptionistsMgt";

/** Field names as an owner reads them. Anything unlisted is title-cased. */
const LABELS: Record<string, string> = {
    price_per_night: "Price per night",
    caution_fee: "Caution fee",
    event_price_per_day: "Price per day",
    event_price_per_half_day: "Price per session",
    event_price_per_hour: "Price per hour",
    additional_fees: "Extra fees",
    max_guests: "Maximum guests",
    is_pet_allowed: "Pets allowed",
    is_party_allowed: "Parties allowed",
};

const label = (key: string) =>
    LABELS[key] ?? key.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

const show = (value: any): string => {
    if (value === null || value === undefined || value === "") return "Not set";
    if (typeof value === "boolean") return value ? "Yes" : "No";
    if (Array.isArray(value)) return value.length ? `${value.length} item${value.length === 1 ? "" : "s"}` : "None";
    if (typeof value === "object") return JSON.stringify(value);
    return String(value);
};

/** What a waiting change would do, side by side with what is there now
 * (PRD 8.2). */
export default function ChangeDetails({ request }: { request: ChangeRequest }) {
    const p = request.payload ?? {};
    const now = request.current ?? request.baseline ?? {};
    const changed = new Set(request.changed_since_request ?? []);

    if (request.target_type === "PROPERTY_CREATE") {
        return (
            <p className="text-sm text-gray-700">
                A new listing, held until you approve it. Nobody else can see it yet, and it goes through
                Aparte&apos;s normal verification after you approve.{" "}
                <Link
                    href={PAGE_ROUTES.dashboard.propertyManagement.allProperties.details(request.property_id)}
                    className="text-primary underline"
                >
                    Review the listing
                </Link>
            </p>
        );
    }

    if (request.target_type === "MEDIA_ADD") {
        return (
            <div className="space-y-2 text-sm text-gray-700">
                <p>A new {p.media_type === "VIDEO" ? "video" : "photo"}{p.category ? ` (${label(String(p.category).toLowerCase())})` : ""}.</p>
                {p.media_type !== "VIDEO" && p.media_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.media_url} alt="Proposed photo" className="max-h-48 rounded-lg border border-gray-200 object-cover" />
                )}
            </div>
        );
    }

    if (request.target_type === "MEDIA_DELETE") {
        const url = (request.baseline ?? {}).media_url;
        return (
            <div className="space-y-2 text-sm text-gray-700">
                <p>Remove this photo or video.</p>
                {url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={url} alt="Photo to remove" className="max-h-48 rounded-lg border border-gray-200 object-cover" />
                )}
            </div>
        );
    }

    if (request.target_type === "UNITS_ADD") {
        const units: any[] = p.units ?? [];
        return (
            <ul className="list-disc pl-5 text-sm text-gray-700 space-y-1">
                {units.map((u, i) => (
                    <li key={i}>
                        {u.name || `Unit ${i + 1}`}
                        {u.price_per_night ? ` · NGN ${Number(u.price_per_night).toLocaleString()} a night` : ""}
                        {u.max_guests ? ` · up to ${u.max_guests} guests` : ""}
                    </li>
                ))}
            </ul>
        );
    }

    if (request.target_type === "AVAILABILITY") {
        const dates: any[] = p.dates ?? [];
        return (
            <ul className="text-sm text-gray-700 space-y-1">
                {dates.map((d, i) => (
                    <li key={i}>
                        {d.date}:{" "}
                        {d.pricing !== undefined && d.pricing !== null
                            ? `NGN ${Number(d.pricing).toLocaleString()}`
                            : "back to the normal price"}
                    </li>
                ))}
            </ul>
        );
    }

    // PROPERTY / UNIT: field by field.
    const keys = Object.keys(p);
    return (
        <div className="overflow-x-auto">
            <table className="w-full text-sm">
                <thead>
                    <tr className="text-left text-xs text-gray-500">
                        <th className="py-1.5 pr-3 font-medium">What</th>
                        <th className="py-1.5 pr-3 font-medium">Now</th>
                        <th className="py-1.5 font-medium">Would become</th>
                    </tr>
                </thead>
                <tbody className="divide-y">
                    {keys.map((key) => (
                        <tr key={key}>
                            <td className="py-1.5 pr-3 text-gray-700">{label(key)}</td>
                            <td className="py-1.5 pr-3 text-gray-500">
                                {show(now[key])}
                                {changed.has(key) && (
                                    <span className="ml-1 text-[11px] text-amber-700">(changed since the request)</span>
                                )}
                            </td>
                            <td className="py-1.5 font-medium text-gray-900">{show(p[key])}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
