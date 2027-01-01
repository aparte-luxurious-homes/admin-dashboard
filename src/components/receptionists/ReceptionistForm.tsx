"use client";

import { useMemo, useState } from "react";
import { toast } from "react-hot-toast";

import CustomModal from "@/src/components/ui/CustomModal";
import { Toggle, primaryButton, secondaryButton } from "@/src/components/links/my-link/shared";
import { getApiErrorMessage } from "@/src/lib/apiError";
import {
    InviteReceptionist,
    PermissionInfo,
    Receptionist,
    ReceptionistList,
    UpdateReceptionist,
} from "@/src/lib/request-handlers/receptionistsMgt";
import type { ReceptionistPermission } from "@/src/lib/receptionist";

/** Switches that touch money get a plain warning beside them (PRD 11.1). */
const MONEY_WARNINGS: Partial<Record<ReceptionistPermission, string>> = {
    create_offline_bookings: "They will collect cash, POS and transfers for you. Each booking shows who collected it.",
    check_in_out: "Checking a guest in releases most of your payout (80%) to your wallet.",
    view_earnings: "They will see what you earn. They can never withdraw.",
};

export default function ReceptionistForm({
    open,
    onClose,
    list,
    properties,
    editing,
    onInvited,
}: {
    open: boolean;
    onClose: () => void;
    list: ReceptionistList;
    properties: { id: string; name: string }[];
    /** Set to edit an existing receptionist; unset to add one. */
    editing?: Receptionist | null;
    onInvited: (receptionist: Receptionist) => void;
}) {
    const [name, setName] = useState(editing?.name ?? "");
    const [phone, setPhone] = useState("");
    const [email, setEmail] = useState("");
    const [propertyIds, setPropertyIds] = useState<string[]>(
        editing?.properties.map((p) => p.id) ?? (properties.length === 1 ? [properties[0].id] : []),
    );
    // Everything starts switched off (PRD section 6).
    const [permissions, setPermissions] = useState<ReceptionistPermission[]>(editing?.permissions ?? []);

    const invite = InviteReceptionist();
    const update = UpdateReceptionist();
    const busy = invite.isPending || update.isPending;

    const needsApproval = useMemo(() => new Set(list.needs_approval), [list.needs_approval]);

    const toggle = (key: ReceptionistPermission, on: boolean) =>
        setPermissions((prev) => (on ? Array.from(new Set([...prev, key])) : prev.filter((p) => p !== key)));

    const toggleProperty = (id: string) =>
        setPropertyIds((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));

    const submit = async () => {
        if (!name.trim()) return toast.error("Enter their name.");
        if (!editing && !phone.trim()) return toast.error("Enter their phone number. The invitation is texted to it.");
        if (propertyIds.length === 0) return toast.error("Choose at least one property.");
        try {
            if (editing) {
                await update.mutateAsync({ id: editing.id, name: name.trim(), property_ids: propertyIds, permissions });
                toast.success(`${name.trim()}'s access is updated.`);
                onClose();
            } else {
                const created = await invite.mutateAsync({
                    name: name.trim(),
                    phone: phone.trim(),
                    email: email.trim() || undefined,
                    property_ids: propertyIds,
                    permissions,
                });
                toast.success(`Invitation sent to ${created.name}.`);
                onInvited(created);
                onClose();
            }
        } catch (error) {
            toast.error(getApiErrorMessage(error, editing ? "Could not save the changes." : "Could not send the invitation."));
        }
    };

    return (
        <CustomModal isOpen={open} onClose={onClose} title={editing ? `Edit ${editing.name}` : "Add a receptionist"}>
            <div className="space-y-5 text-sm text-gray-800">
                <div className="space-y-3">
                    <label className="block">
                        <span className="text-xs font-semibold text-gray-600">Their name</span>
                        <input
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            className="mt-1 w-full h-10 px-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/20 outline-none"
                            placeholder="e.g. Chioma"
                        />
                    </label>
                    {!editing && (
                        <>
                            <label className="block">
                                <span className="text-xs font-semibold text-gray-600">Phone number</span>
                                <input
                                    value={phone}
                                    onChange={(e) => setPhone(e.target.value)}
                                    inputMode="tel"
                                    className="mt-1 w-full h-10 px-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/20 outline-none"
                                    placeholder="0803 000 0000"
                                />
                                <span className="mt-1 block text-xs text-gray-500">
                                    The invitation and the sign-in code go to this number. If they already use Aparte
                                    as a guest, their account is reused.
                                </span>
                            </label>
                            <label className="block">
                                <span className="text-xs font-semibold text-gray-600">Email (optional)</span>
                                <input
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    type="email"
                                    className="mt-1 w-full h-10 px-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/20 outline-none"
                                    placeholder="name@example.com"
                                />
                            </label>
                        </>
                    )}
                </div>

                <div>
                    <p className="text-xs font-semibold text-gray-600">Which properties</p>
                    <p className="text-xs text-gray-500">They will not see your other properties at all.</p>
                    <div className="mt-2 max-h-40 overflow-y-auto rounded-lg border border-gray-200 divide-y">
                        {properties.length === 0 && (
                            <p className="p-3 text-xs text-gray-500">You have no properties yet.</p>
                        )}
                        {properties.map((p) => (
                            <label key={p.id} className="flex items-center gap-3 p-2.5 cursor-pointer hover:bg-gray-50">
                                <input
                                    type="checkbox"
                                    className="w-4 h-4 text-primary rounded border-gray-300"
                                    checked={propertyIds.includes(p.id)}
                                    onChange={() => toggleProperty(p.id)}
                                />
                                <span>{p.name}</span>
                            </label>
                        ))}
                    </div>
                </div>

                <div>
                    <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold text-gray-600">What they can do</p>
                        <div className="flex gap-1.5">
                            {list.presets.map((preset) => (
                                <button
                                    key={preset.key}
                                    type="button"
                                    onClick={() => setPermissions(preset.permissions)}
                                    className="px-2 py-1 text-[11px] font-medium rounded-md border border-gray-200 text-gray-600 hover:bg-gray-50"
                                    title={`Start from the ${preset.label} set`}
                                >
                                    {preset.label}
                                </button>
                            ))}
                        </div>
                    </div>
                    <p className="text-xs text-gray-500">
                        Everything starts off. They can always see bookings, guests, open nights and prices on
                        their properties. They can never withdraw or touch your bank details.
                    </p>
                    <div className="mt-2 divide-y rounded-lg border border-gray-200">
                        {list.catalogue.map((perm: PermissionInfo) => (
                            <div key={perm.key} className="flex items-start gap-3 p-3">
                                <div className="flex-1">
                                    <p className="font-medium text-gray-900">
                                        {perm.label}
                                        {needsApproval.has(perm.key) && (
                                            <span className="ml-2 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                                                You approve
                                            </span>
                                        )}
                                    </p>
                                    <p className="text-xs text-gray-500">{perm.description}</p>
                                    {permissions.includes(perm.key) && MONEY_WARNINGS[perm.key] && (
                                        <p className="mt-1 text-xs text-amber-700">{MONEY_WARNINGS[perm.key]}</p>
                                    )}
                                </div>
                                <Toggle
                                    checked={permissions.includes(perm.key)}
                                    onChange={(on) => toggle(perm.key, on)}
                                    label={perm.label}
                                />
                            </div>
                        ))}
                    </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                    <button type="button" onClick={onClose} className={secondaryButton}>
                        Cancel
                    </button>
                    <button type="button" onClick={submit} disabled={busy} className={primaryButton}>
                        {busy ? "Saving..." : editing ? "Save changes" : "Send invitation"}
                    </button>
                </div>
            </div>
        </CustomModal>
    );
}
