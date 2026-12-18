"use client";

import { useRef, useState } from "react";
import { Icon } from "@iconify/react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getApiErrorMessage } from "@/src/lib/apiError";
import {
  CardFormat,
  ICardBlocker,
  ICardState,
  useDownloadMyCard,
  useMyCard,
  useMyCardPreview,
  useUploadMyPhoto,
} from "@/src/lib/request-handlers/idCardMgt";
import CardPreviewFrame from "./CardPreviewFrame";
import PhotoCropModal from "./PhotoCropModal";
import CardStatusBadge from "./CardStatusBadge";

const PHOTO_ACCEPT = "image/jpeg,image/png,image/webp";

/**
 * The agent's ID card (PRD "Agent ID Card Generator", FR-1..FR-9).
 *
 * Everything on the card is read-only here except the photo. The page shows
 * the live card, says plainly why it can't be downloaded yet, and tells the
 * agent whether that is something they can fix (upload a photo) or something
 * only Aparte can (zone, name, signature, card status) — contact support.
 */
export default function MyIdCardView() {
  const card = useMyCard();
  const state = card.data;
  const preview = useMyCardPreview(!!state?.can_preview);
  const upload = useUploadMyPhoto();
  const download = useDownloadMyCard();

  const fileInput = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<File | null>(null);
  const [downloading, setDownloading] = useState<CardFormat | null>(null);

  const choosePhoto = () => fileInput.current?.click();

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!PHOTO_ACCEPT.split(",").includes(file.type)) {
      toast.error("Please choose a JPG, PNG or WEBP photo.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("That photo is over 10 MB. Please choose a smaller one.");
      return;
    }
    setPicked(file);
  };

  const savePhoto = async (cropped: File) => {
    try {
      await upload.mutateAsync(cropped);
      toast.success("Photo saved. Your ID card is updated.");
      setPicked(null);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "We couldn't save your photo. Please try again."));
    }
  };

  const onDownload = async (format: CardFormat) => {
    if (!state?.agent_code) return;
    setDownloading(format);
    try {
      await download.mutateAsync({ format, agentCode: state.agent_code });
    } catch (err) {
      toast.error(getApiErrorMessage(err, "We couldn't generate your ID card. Please try again."));
      card.refetch();
    } finally {
      setDownloading(null);
    }
  };

  if (card.isLoading) {
    return (
      <div className="grid gap-8 md:grid-cols-[minmax(0,360px)_1fr]">
        <Skeleton className="w-full aspect-[1275/2022] rounded-[14px]" />
        <div className="space-y-4">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-10 w-64" />
        </div>
      </div>
    );
  }

  if (card.isError || !state) {
    return (
      <div className="rounded-2xl border border-gray-100 p-8 text-center">
        <Icon icon="lucide:id-card" width={28} className="mx-auto text-gray-400" />
        <p className="mt-3 text-gray-700">
          {getApiErrorMessage(card.error, "We couldn't load your ID card.")}
        </p>
        <Button variant="outline" className="mt-4" onClick={() => card.refetch()}>Try again</Button>
      </div>
    );
  }

  if (state.status === "REVOKED") {
    return <RevokedState state={state} />;
  }

  const photoBlocker = state.blockers.find((b) => b.action === "UPLOAD_PHOTO");
  const supportBlockers = state.blockers.filter((b) => b.action === "CONTACT_SUPPORT");

  return (
    <>
      <input ref={fileInput} type="file" accept={PHOTO_ACCEPT} className="hidden" onChange={onFile} />

      <div className="grid gap-8 md:grid-cols-[minmax(0,360px)_1fr] items-start">
        <div className="w-full max-w-[360px] mx-auto md:mx-0">
          <CardPreviewFrame
            html={preview.data?.html}
            width={preview.data?.width}
            height={preview.data?.height}
            loading={preview.isLoading}
          />
        </div>

        <div className="space-y-6 min-w-0">
          <div className="flex items-center gap-3">
            <span className="text-sm text-gray-500">Card status</span>
            <CardStatusBadge status={state.status} label={state.status_label} />
          </div>

          {photoBlocker && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border border-[#028090]/30 bg-[#028090]/5 p-4">
              <Icon icon="lucide:camera" width={22} className="text-[#028090] shrink-0" />
              <p className="flex-1 text-sm font-medium text-gray-800">{photoBlocker.message}</p>
              <Button onClick={choosePhoto} className="bg-[#028090] hover:bg-[#016171]">
                Upload photo
              </Button>
            </div>
          )}

          {supportBlockers.map((b) => (
            <SupportNotice key={b.code} blocker={b} />
          ))}

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 rounded-2xl border border-gray-100 p-5">
            <Field label="Agent ID" value={state.agent_code} />
            <Field label="Holder name" value={state.holder_name} />
            <Field label="Zone" value={state.zone} missing="Not set yet" />
            <Field label="Issued" value={state.issued} />
            <p className="sm:col-span-2 text-xs text-gray-500">
              These details come from your Aparte account and can&apos;t be edited here. If
              something is wrong, please contact support.
            </p>
          </dl>

          <div className="space-y-3">
            <div className="flex flex-wrap gap-3">
              <Button
                onClick={() => onDownload("png")}
                disabled={!state.can_download || downloading !== null}
                className="bg-[#028090] hover:bg-[#016171]"
              >
                <Icon icon="lucide:download" width={16} className="mr-2" />
                {downloading === "png" ? "Generating…" : "Download PNG"}
              </Button>
              <Button
                variant="outline"
                onClick={() => onDownload("pdf")}
                disabled={!state.can_download || downloading !== null}
              >
                <Icon icon="lucide:file-text" width={16} className="mr-2" />
                {downloading === "pdf" ? "Generating…" : "Download PDF"}
              </Button>
              {state.has_photo && (
                <Button variant="ghost" onClick={choosePhoto} disabled={upload.isPending}>
                  <Icon icon="lucide:image-plus" width={16} className="mr-2" />
                  Replace photo
                </Button>
              )}
            </div>
            {!state.can_download && (
              <p className="text-xs text-gray-500">
                Download unlocks once everything above is sorted.
              </p>
            )}
            {state.can_download && (
              <p className="text-xs text-gray-500">
                PNG is 1275 × 2022 px. PDF is card size (54 × 85.6 mm), ready to print.
              </p>
            )}
          </div>
        </div>
      </div>

      <PhotoCropModal
        file={picked}
        isOpen={!!picked}
        onClose={() => setPicked(null)}
        onConfirm={savePhoto}
        busy={upload.isPending}
      />
    </>
  );
}

function Field({ label, value, missing = "—" }: { label: string; value: string | null; missing?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold uppercase tracking-wider text-[#028090]">{label}</dt>
      <dd className={`mt-1 break-words ${value ? "text-gray-900 font-medium" : "text-gray-400 italic"}`}>
        {value || missing}
      </dd>
    </div>
  );
}

function SupportNotice({ blocker }: { blocker: ICardBlocker }) {
  return (
    <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
      <Icon icon="lucide:life-buoy" width={20} className="text-amber-600 shrink-0 mt-0.5" />
      <p className="text-sm text-amber-900">{blocker.message}</p>
    </div>
  );
}

function RevokedState({ state }: { state: ICardState }) {
  return (
    <div className="max-w-lg rounded-2xl border border-red-100 bg-red-50/60 p-8">
      <div className="flex items-center gap-3">
        <Icon icon="lucide:shield-x" width={26} className="text-red-600" />
        <CardStatusBadge status={state.status} label={state.status_label} />
      </div>
      <p className="mt-4 text-gray-800">
        {state.blockers[0]?.message ??
          "Your ID card has been revoked, so it can't be viewed or downloaded. Please contact support."}
      </p>
    </div>
  );
}
