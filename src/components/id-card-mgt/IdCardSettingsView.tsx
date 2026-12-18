"use client";

import { useRef, useState } from "react";
import { Icon } from "@iconify/react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getApiErrorMessage } from "@/src/lib/apiError";
import { formatDate } from "@/src/lib/utils";
import {
  useActivateCardTemplate,
  useAddCardTemplate,
  useCardSettings,
  useUploadSignature,
} from "@/src/lib/request-handlers/idCardMgt";

/**
 * Agent ID card settings (FR-10, FR-12): the issuer signature printed on every
 * card, and the card template's versions. Admins only — the page guards the
 * route and the API refuses everyone else.
 */
export default function IdCardSettingsView() {
  const settings = useCardSettings();
  const uploadSignature = useUploadSignature();
  const addTemplate = useAddCardTemplate();
  const activate = useActivateCardTemplate();

  const sigInput = useRef<HTMLInputElement>(null);
  const tplInput = useRef<HTMLInputElement>(null);
  const [notes, setNotes] = useState("");

  const onSignature = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.type !== "image/png") {
      toast.error("The signature must be a PNG with a transparent background.");
      return;
    }
    if (file.size > 1024 * 1024) {
      toast.error("The signature must be 1 MB or smaller.");
      return;
    }
    try {
      await uploadSignature.mutateAsync(file);
      toast.success("Signature saved. Every card generated from now on uses it.");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Couldn't save the signature."));
    }
  };

  const onTemplate = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const added = await addTemplate.mutateAsync({ file, notes });
      setNotes("");
      toast.success(`Template v${added.version} added. Activate it to start using it.`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Couldn't add the template."));
    }
  };

  const onActivate = async (version: number) => {
    if (!window.confirm(`Print every agent's card with template v${version} from now on?`)) return;
    try {
      await activate.mutateAsync(version);
      toast.success(`Template v${version} is now active.`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Couldn't activate that template."));
    }
  };

  if (settings.isLoading) return <Skeleton className="h-64 w-full rounded-2xl" />;
  if (settings.isError || !settings.data) {
    return <p className="text-sm text-red-600">{getApiErrorMessage(settings.error, "Couldn't load ID card settings.")}</p>;
  }
  const { signature, templates, active_template_version } = settings.data;

  return (
    <div className="space-y-6 max-w-3xl">
      <section className="rounded-2xl border border-gray-100 p-5">
        <h4 className="font-semibold text-gray-900">Issuer signature</h4>
        <p className="mt-1 text-sm text-gray-500">
          Printed in the Signature field of every agent ID card. A PNG with a transparent
          background, up to 1 MB. Replacing it changes every card generated afterwards. Agents
          can&apos;t download a card until one is uploaded.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <div className="flex h-24 w-72 items-center justify-center rounded-xl bg-[#0e1417] p-3">
            {signature.present && signature.data_uri ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={signature.data_uri} alt="Current signature" className="max-h-full max-w-full object-contain" />
            ) : (
              <span className="text-xs text-gray-400">No signature yet</span>
            )}
          </div>
          <div className="space-y-2">
            <input ref={sigInput} type="file" accept="image/png" className="hidden" onChange={onSignature} />
            <Button
              onClick={() => sigInput.current?.click()}
              disabled={uploadSignature.isPending}
              className="bg-[#028090] hover:bg-[#016171]"
            >
              <Icon icon="lucide:upload" width={16} className="mr-2" />
              {uploadSignature.isPending ? "Saving…" : signature.present ? "Replace signature" : "Upload signature"}
            </Button>
            {signature.uploaded_at && (
              <p className="text-xs text-gray-500">Uploaded {formatDate(signature.uploaded_at)}</p>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-gray-100 p-5">
        <h4 className="font-semibold text-gray-900">Card template</h4>
        <p className="mt-1 text-sm text-gray-500">
          The HTML every card is drawn from. A new version is added inactive; activate it to
          start printing with it. Older versions are kept, so you can switch back at any time.
        </p>

        <ul className="mt-4 divide-y divide-gray-100 rounded-xl border border-gray-100">
          {templates.map((t) => (
            <li key={t.version} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="font-medium text-gray-900">
                  v{t.version}
                  {t.version === active_template_version && (
                    <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">Active</span>
                  )}
                </p>
                <p className="text-xs text-gray-500 truncate">
                  {t.notes || (t.bundled ? "Bundled with the platform" : "No notes")}
                  {t.created_at && ` · added ${formatDate(t.created_at)}`}
                </p>
              </div>
              {t.version !== active_template_version && (
                <Button variant="outline" size="sm" onClick={() => onActivate(t.version)} disabled={activate.isPending}>
                  Activate
                </Button>
              )}
            </li>
          ))}
        </ul>

        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className="flex-1 min-w-[220px]">
            <span className="text-sm font-medium text-gray-700">Notes for the new version</span>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={255}
              placeholder="What changed"
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
            />
          </label>
          <input ref={tplInput} type="file" accept=".html,text/html" className="hidden" onChange={onTemplate} />
          <Button variant="outline" onClick={() => tplInput.current?.click()} disabled={addTemplate.isPending}>
            <Icon icon="lucide:file-code" width={16} className="mr-2" />
            {addTemplate.isPending ? "Uploading…" : "Upload new version"}
          </Button>
        </div>
      </section>
    </div>
  );
}
