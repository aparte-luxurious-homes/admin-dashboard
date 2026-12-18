import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axiosRequest from "../api";
import { API_ROUTES } from "../routes/endpoints";

/**
 * Agent ID card (api-v1 services/credentials/card_router.py).
 *
 * The server decides everything: what the card prints, whether it can be
 * downloaded, and why not. `blockers` carries the reasons in the order to show
 * them; `action` says who can fix each (the agent, or only Aparte).
 */

export type CardStatus = "ACTIVE" | "REVOKED" | "SUSPENDED" | "PENDING" | "EXPIRED";

export interface ICardBlocker {
  code: string;            // PHOTO_REQUIRED | ZONE_MISSING | NAME_MISSING | SIGNATURE_MISSING | REVOKED | EXPIRED | ...
  field: string | null;
  message: string;
  action: "UPLOAD_PHOTO" | "CONTACT_SUPPORT";
}

export interface ICardState {
  status: CardStatus;
  status_label: string;
  agent_code: string | null;
  holder_name: string | null;
  zone: string | null;
  issued: string | null;
  has_photo: boolean;
  photo_updated_at: string | null;
  can_preview: boolean;
  can_download: boolean;
  blockers: ICardBlocker[];
  template_version: number;
}

export interface ICardPreview {
  html: string;
  width: number;
  height: number;
}

export interface ICardTemplateInfo {
  version: number;
  is_active: boolean;
  notes: string | null;
  created_at: string | null;
  activated_at: string | null;
  created_by: string | null;
  bundled: boolean;
}

export interface ICardSettings {
  signature: {
    present: boolean;
    width: number | null;
    height: number | null;
    uploaded_at: string | null;
    uploaded_by: string | null;
    data_uri: string | null;
  };
  active_template_version: number;
  templates: ICardTemplateInfo[];
}

export type CardFormat = "png" | "pdf";

const KEYS = {
  mine: ["id-card", "mine"] as const,
  minePreview: ["id-card", "mine", "preview"] as const,
  byUser: (userId: string) => ["id-card", "by-user", userId] as const,
  preview: (code: string) => ["id-card", "preview", code] as const,
  settings: ["id-card", "settings"] as const,
};

const multipart = {
  headers: { "Content-Type": "multipart/form-data" },
  transformRequest: (data: unknown, headers?: Record<string, unknown>) => {
    if (headers) delete headers["Content-Type"];
    return data;
  },
};

/** Save a blob under a file name (the browser's download, not a new tab). */
function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * A blob request's error body is a Blob too, so getApiErrorMessage would find
 * nothing in it. Turn it back into JSON so the server's reason reaches the toast.
 */
async function rethrowBlobError(err: unknown): Promise<never> {
  const response = (err as { response?: { data?: unknown } })?.response;
  if (response?.data instanceof Blob) {
    try {
      response.data = JSON.parse(await response.data.text());
    } catch {
      /* not JSON: leave it, the caller's fallback message applies */
    }
  }
  throw err;
}

// ------------------------------------------------------------------ agent

export function useMyCard(enabled = true) {
  return useQuery({
    queryKey: KEYS.mine,
    enabled,
    queryFn: async () => (await axiosRequest.get(API_ROUTES.idCard.mine)).data as ICardState,
  });
}

export function useMyCardPreview(enabled = true) {
  return useQuery({
    queryKey: KEYS.minePreview,
    enabled,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => (await axiosRequest.get(API_ROUTES.idCard.minePreview)).data as ICardPreview,
  });
}

export function useUploadMyPhoto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return (await axiosRequest.put(API_ROUTES.idCard.minePhoto, form, multipart)).data as ICardState;
    },
    onSuccess: (state) => {
      queryClient.setQueryData(KEYS.mine, state);
      queryClient.invalidateQueries({ queryKey: KEYS.minePreview });
    },
  });
}

export function useDownloadMyCard() {
  return useMutation({
    mutationFn: async ({ format, agentCode }: { format: CardFormat; agentCode: string }) => {
      const resp = await axiosRequest
        .get(API_ROUTES.idCard.mineDownload(format), { responseType: "blob", timeout: 90_000 })
        .catch(rethrowBlobError);
      saveBlob(resp.data as Blob, `aparte-agent-id-${agentCode}.${format}`);
    },
  });
}

// ------------------------------------------------------------------ staff

export function useAgentCard(userId: string | undefined) {
  return useQuery({
    queryKey: KEYS.byUser(userId ?? ""),
    enabled: !!userId,
    retry: false,
    queryFn: async () => (await axiosRequest.get(API_ROUTES.idCard.byUser(userId!))).data as ICardState,
  });
}

export function useAgentCardPreview(agentCode: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: KEYS.preview(agentCode ?? ""),
    enabled: !!agentCode && enabled,
    queryFn: async () =>
      (await axiosRequest.get(API_ROUTES.idCard.cardPreview(agentCode!))).data as ICardPreview,
  });
}

function useStaffCardMutation<TVars = void, TData = unknown>(
  userId: string,
  fn: (vars: TVars) => Promise<TData>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: KEYS.byUser(userId) });
      queryClient.invalidateQueries({ queryKey: ["id-card", "preview"] });
    },
  });
}

export interface ICardAdminUpdate {
  holder_name?: string;
  zone?: string | null;
  card_issued_on?: string | null;   // YYYY-MM-DD, or null to clear the override
}

export function useUpdateAgentCard(userId: string, agentCode: string) {
  return useStaffCardMutation(userId, async (body: ICardAdminUpdate) =>
    (await axiosRequest.patch(API_ROUTES.idCard.card(agentCode), body)).data as ICardState);
}

export function useResetAgentPhoto(userId: string, agentCode: string) {
  return useStaffCardMutation<void, ICardState>(userId, async () =>
    (await axiosRequest.delete(API_ROUTES.idCard.cardPhoto(agentCode))).data as ICardState);
}

/** Revoke (REVOKED) or reinstate (ACTIVE) — the credential's own status. */
export function useSetCardStatus(userId: string, agentCode: string) {
  return useStaffCardMutation(userId, async (status: "REVOKED" | "ACTIVE") =>
    (await axiosRequest.patch(API_ROUTES.idCard.credential(agentCode), { status })).data);
}

// ------------------------------------------------------------------ settings

export function useCardSettings(enabled = true) {
  return useQuery({
    queryKey: KEYS.settings,
    enabled,
    queryFn: async () => (await axiosRequest.get(API_ROUTES.idCard.settings)).data as ICardSettings,
  });
}

function useSettingsMutation<TVars, TData>(fn: (vars: TVars) => Promise<TData>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: KEYS.settings });
      queryClient.invalidateQueries({ queryKey: ["id-card"] });
    },
  });
}

export function useUploadSignature() {
  return useSettingsMutation(async (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return (await axiosRequest.put(API_ROUTES.idCard.signature, form, multipart)).data as ICardSettings;
  });
}

export function useAddCardTemplate() {
  return useSettingsMutation(async ({ file, notes }: { file: File; notes?: string }) => {
    const form = new FormData();
    form.append("file", file);
    if (notes?.trim()) form.append("notes", notes.trim());
    return (await axiosRequest.post(API_ROUTES.idCard.templates, form, multipart)).data as ICardTemplateInfo;
  });
}

export function useActivateCardTemplate() {
  return useSettingsMutation(async (version: number) =>
    (await axiosRequest.post(API_ROUTES.idCard.activateTemplate(version))).data as ICardSettings);
}
