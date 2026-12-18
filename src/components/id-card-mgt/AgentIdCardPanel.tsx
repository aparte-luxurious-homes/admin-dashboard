"use client";

import { useState } from "react";
import { Icon } from "@iconify/react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import CustomModal from "@/src/components/ui/CustomModal";
import { usePermissions } from "@/src/hooks/usePermissions";
import { UserRole } from "@/src/lib/enums";
import { getApiErrorMessage } from "@/src/lib/apiError";
import {
  ICardState,
  useAgentCard,
  useAgentCardPreview,
  useResetAgentPhoto,
  useSetCardStatus,
  useUpdateAgentCard,
} from "@/src/lib/request-handlers/idCardMgt";
import CardPreviewFrame from "./CardPreviewFrame";
import CardStatusBadge from "./CardStatusBadge";

// Mirrors the API: credentials.view_card (staff) vs credentials.manage_card and
// credentials.update (admins). The server enforces both; this only hides buttons.
const VIEW_ROLES = [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.OPERATIONS_ADMIN, UserRole.SUPPORT_ADMIN];
const MANAGE_ROLES = [UserRole.SUPER_ADMIN, UserRole.ADMIN];

/** The agent's ID card on the admin agent detail page (FR-11, 13, 14, 15). */
export default function AgentIdCardPanel({ userId }: { userId: string }) {
  const { role } = usePermissions();
  const canView = VIEW_ROLES.includes(role as UserRole);
  const canManage = MANAGE_ROLES.includes(role as UserRole);

  const card = useAgentCard(canView ? userId : undefined);
  const state = card.data;
  const [showPreview, setShowPreview] = useState(false);
  const [editing, setEditing] = useState(false);

  if (!canView) return null;

  return (
    <section className="mt-6 rounded-2xl border border-gray-100 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Icon icon="lucide:id-card" width={20} className="text-[#028090]" />
          <h4 className="font-semibold text-gray-900">ID card</h4>
          {state && <CardStatusBadge status={state.status} label={state.status_label} />}
        </div>
        {state && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setShowPreview((v) => !v)}>
              {showPreview ? "Hide card" : "View card"}
            </Button>
            {canManage && state.agent_code && (
              <ManageButtons userId={userId} state={state} onEdit={() => setEditing(true)} />
            )}
          </div>
        )}
      </div>

      {card.isLoading ? (
        <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-10" />)}
        </div>
      ) : card.isError || !state ? (
        <p className="mt-3 text-sm text-gray-500">
          {(card.error as { response?: { status?: number } })?.response?.status === 404
            ? "This agent has no ID card yet. It is created the first time they open ID Card, or by the launch backfill."
            : getApiErrorMessage(card.error, "Couldn't load this agent's ID card.")}
        </p>
      ) : (
        <>
          <dl className="mt-4 grid grid-cols-2 md:grid-cols-5 gap-4 text-sm">
            <Item label="Agent ID" value={state.agent_code} />
            <Item label="Holder name" value={state.holder_name} />
            <Item label="Zone" value={state.zone} missing="Not set" />
            <Item label="Issued" value={state.issued} />
            <Item label="Photo" value={state.has_photo ? "Uploaded" : null} missing="None yet" />
          </dl>
          {state.blockers.length > 0 && (
            <ul className="mt-4 space-y-1 text-sm text-amber-800">
              {state.blockers.map((b) => (
                <li key={b.code} className="flex gap-2">
                  <Icon icon="lucide:circle-alert" width={16} className="mt-0.5 shrink-0" />
                  <span>
                    <span className="font-medium">{b.code.replace(/_/g, " ").toLowerCase()}</span>
                    {" · "}{b.action === "UPLOAD_PHOTO" ? "the agent uploads a photo" : "needs an admin"}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {showPreview && state.agent_code && <Preview agentCode={state.agent_code} />}
        </>
      )}

      {editing && state?.agent_code && (
        <EditCardModal userId={userId} state={state} onClose={() => setEditing(false)} />
      )}
    </section>
  );
}

function Item({ label, value, missing = "—" }: { label: string; value: string | null; missing?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-gray-500">{label}</dt>
      <dd className={`mt-0.5 break-words ${value ? "text-gray-900 font-medium" : "text-gray-400 italic"}`}>
        {value || missing}
      </dd>
    </div>
  );
}

function Preview({ agentCode }: { agentCode: string }) {
  const preview = useAgentCardPreview(agentCode);
  return (
    <div className="mt-5 w-full max-w-[260px]">
      {preview.isError ? (
        <p className="text-sm text-red-600">{getApiErrorMessage(preview.error, "Couldn't load the card.")}</p>
      ) : (
        <CardPreviewFrame html={preview.data?.html} loading={preview.isLoading} />
      )}
    </div>
  );
}

function ManageButtons({ userId, state, onEdit }: { userId: string; state: ICardState; onEdit: () => void }) {
  const code = state.agent_code!;
  const resetPhoto = useResetAgentPhoto(userId, code);
  const setStatus = useSetCardStatus(userId, code);
  const revoked = state.status === "REVOKED";

  const onReset = async () => {
    if (!window.confirm("Remove this agent's photo? They will have to upload a new one before they can download their card.")) return;
    try {
      await resetPhoto.mutateAsync();
      toast.success("Photo removed. The agent will be asked to upload a new one.");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Couldn't remove the photo."));
    }
  };

  const onToggle = async () => {
    const next = revoked ? "ACTIVE" : "REVOKED";
    const prompt = revoked
      ? "Reinstate this card? The agent can view and download it again, and it verifies as authorised."
      : "Revoke this card? The agent can no longer view or download it, and scanning it shows it as revoked.";
    if (!window.confirm(prompt)) return;
    try {
      await setStatus.mutateAsync(next);
      toast.success(revoked ? "Card reinstated." : "Card revoked.");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Couldn't change the card's status."));
    }
  };

  return (
    <>
      <Button variant="outline" size="sm" onClick={onEdit}>Edit details</Button>
      {state.has_photo && (
        <Button variant="outline" size="sm" onClick={onReset} disabled={resetPhoto.isPending}>Reset photo</Button>
      )}
      <Button
        variant={revoked ? "outline" : "destructive"}
        size="sm"
        onClick={onToggle}
        disabled={setStatus.isPending}
      >
        {revoked ? "Reinstate" : "Revoke"}
      </Button>
    </>
  );
}

/** Zone and name (what agents are told to contact support about) and the Issued override. */
function EditCardModal({ userId, state, onClose }: { userId: string; state: ICardState; onClose: () => void }) {
  const update = useUpdateAgentCard(userId, state.agent_code!);
  const [holderName, setHolderName] = useState(state.holder_name ?? "");
  const [zone, setZone] = useState(state.zone ?? "");
  const [issuedOn, setIssuedOn] = useState("");
  const [clearIssued, setClearIssued] = useState(false);

  const save = async () => {
    const body: Record<string, string | null> = {};
    if (holderName.trim() && holderName.trim() !== (state.holder_name ?? "")) body.holder_name = holderName.trim();
    if (zone.trim() !== (state.zone ?? "")) body.zone = zone.trim() || null;
    if (clearIssued) body.card_issued_on = null;
    else if (issuedOn) body.card_issued_on = issuedOn;
    if (!Object.keys(body).length) {
      onClose();
      return;
    }
    try {
      await update.mutateAsync(body);
      toast.success("ID card updated.");
      onClose();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Couldn't update the card."));
    }
  };

  return (
    <CustomModal isOpen onClose={onClose} title="Edit ID card details">
      <div className="space-y-4">
        <label className="block">
          <span className="text-sm font-medium text-gray-700">Holder name</span>
          <input
            value={holderName}
            onChange={(e) => setHolderName(e.target.value)}
            maxLength={255}
            className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
          <span className="text-xs text-gray-500">Printed as typed. Very long names are fitted automatically.</span>
        </label>
        <label className="block">
          <span className="text-sm font-medium text-gray-700">Zone</span>
          <input
            value={zone}
            onChange={(e) => setZone(e.target.value)}
            maxLength={255}
            placeholder="e.g. Ibadan, Oyo"
            className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
          <span className="text-xs text-gray-500">The agent can&apos;t download their card until this is set.</span>
        </label>
        <div>
          <span className="text-sm font-medium text-gray-700">Issued date on the card</span>
          <p className="text-xs text-gray-500">Currently printed: {state.issued ?? "—"}. Changing it does not change how long the card is valid.</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <input
              type="date"
              value={issuedOn}
              disabled={clearIssued}
              onChange={(e) => setIssuedOn(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
            <label className="flex items-center gap-2 text-sm text-gray-600">
              <input type="checkbox" checked={clearIssued} onChange={(e) => setClearIssued(e.target.checked)} />
              Use the original issue date
            </label>
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t pt-3">
          <Button variant="outline" onClick={onClose} disabled={update.isPending}>Cancel</Button>
          <Button onClick={save} disabled={update.isPending} className="bg-[#028090] hover:bg-[#016171]">
            {update.isPending ? "Saving…" : "Save"}
          </Button>
        </div>
      </div>
    </CustomModal>
  );
}
