import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axiosRequest from "../api";
import { API_ROUTES } from "../routes/endpoints";
import type { ReceptionistPermission } from "../receptionist";

/**
 * An owner's front desk (api-v1 services/receptionists): managing
 * receptionists, the activity log, and the changes waiting for approval.
 * The receptionist's own side is the `My*` hooks at the bottom.
 */

enum ReceptionistKeys {
    list = "receptionists",
    activity = "receptionistActivity",
    approvals = "receptionistApprovals",
    approval = "receptionistApproval",
    myRequests = "receptionistMyRequests",
    invitation = "receptionistInvitation",
}

const unwrap = (resp: any) => resp?.data?.data ?? resp?.data;

export interface ReceptionistProperty {
    id: string;
    name: string;
    awaiting_owner_approval: boolean;
}

export interface Receptionist {
    id: string;
    name: string;
    status: "INVITED" | "ACTIVE" | "PAUSED";
    permissions: ReceptionistPermission[];
    properties: ReceptionistProperty[];
    phone?: string | null;
    email?: string | null;
    invited_at?: string | null;
    accepted_at?: string | null;
    paused_at?: string | null;
    invite_expires_at?: string | null;
    pending_requests?: number;
    // Returned by invite / resend only.
    invite_url?: string;
    invite_sms_sent?: boolean;
    invite_email_sent?: boolean;
}

export interface PermissionInfo {
    key: ReceptionistPermission;
    label: string;
    description: string;
}

export interface ReceptionistList {
    items: Receptionist[];
    limit: number;
    remaining: number;
    catalogue: PermissionInfo[];
    needs_approval: ReceptionistPermission[];
    presets: { key: string; label: string; permissions: ReceptionistPermission[] }[];
}

export interface ActivityEntry {
    id: string;
    receptionist_id: string;
    receptionist_name: string | null;
    by_owner: boolean;
    property_id: string | null;
    property_name: string | null;
    action: string;
    summary: string;
    entity_type: string | null;
    entity_id: string | null;
    details: Record<string, any>;
    created_at: string | null;
}

export type RequestStatus =
    | "PENDING" | "APPLYING" | "APPROVED" | "DECLINED" | "FAILED" | "LAPSED" | "WITHDRAWN";

export interface ChangeRequest {
    id: string;
    receptionist_id: string;
    receptionist_name: string | null;
    property_id: string;
    property_name: string | null;
    target_type: string;
    target_id: string | null;
    action: string;
    permission: ReceptionistPermission;
    summary: string;
    payload: Record<string, any>;
    baseline: Record<string, any>;
    current?: Record<string, any>;
    changed_since_request?: string[];
    status: RequestStatus;
    expires_at: string | null;
    decided_at: string | null;
    decision_note: string | null;
    apply_error: string | null;
    created_at: string | null;
}

export interface Paged<T> {
    items: T[];
    total: number;
    page: number;
    size: number;
    pages: number;
    pending_total?: number;
}

// ---------------------------------------------------------------------------
// Owner
// ---------------------------------------------------------------------------

export function GetReceptionists(enabled = true) {
    const query = useQuery({
        queryKey: [ReceptionistKeys.list],
        queryFn: () => axiosRequest.get(API_ROUTES.receptionists.base),
        enabled,
    });
    return { ...query, list: unwrap(query.data) as ReceptionistList | undefined };
}

const useInvalidateList = () => {
    const queryClient = useQueryClient();
    return () => {
        queryClient.invalidateQueries({ queryKey: [ReceptionistKeys.list] });
        queryClient.invalidateQueries({ queryKey: [ReceptionistKeys.activity] });
    };
};

export interface InvitePayload {
    name: string;
    phone: string;
    email?: string;
    property_ids: string[];
    permissions: ReceptionistPermission[];
}

export function InviteReceptionist() {
    const invalidate = useInvalidateList();
    return useMutation({
        mutationFn: async (payload: InvitePayload) =>
            unwrap(await axiosRequest.post(API_ROUTES.receptionists.base, payload)) as Receptionist,
        onSuccess: invalidate,
    });
}

export function UpdateReceptionist() {
    const invalidate = useInvalidateList();
    return useMutation({
        mutationFn: async ({ id, ...payload }: { id: string; name?: string; property_ids?: string[]; permissions?: ReceptionistPermission[] }) =>
            unwrap(await axiosRequest.patch(API_ROUTES.receptionists.one(id), payload)) as Receptionist,
        onSuccess: invalidate,
    });
}

export function SetReceptionistPaused() {
    const invalidate = useInvalidateList();
    return useMutation({
        mutationFn: async ({ id, paused }: { id: string; paused: boolean }) =>
            unwrap(await axiosRequest.post(
                paused ? API_ROUTES.receptionists.pause(id) : API_ROUTES.receptionists.resume(id),
            )) as Receptionist,
        onSuccess: invalidate,
    });
}

export function ResendReceptionistInvite() {
    const invalidate = useInvalidateList();
    return useMutation({
        mutationFn: async (id: string) =>
            unwrap(await axiosRequest.post(API_ROUTES.receptionists.resendInvite(id))) as Receptionist,
        onSuccess: invalidate,
    });
}

export function RemoveReceptionist() {
    const invalidate = useInvalidateList();
    return useMutation({
        mutationFn: (id: string) => axiosRequest.delete(API_ROUTES.receptionists.one(id)),
        onSuccess: invalidate,
    });
}

export function GetReceptionistActivity(params: { receptionistId?: string; propertyId?: string; page: number; size?: number }) {
    const { receptionistId, propertyId, page, size = 20 } = params;
    const query = useQuery({
        queryKey: [ReceptionistKeys.activity, receptionistId ?? "", propertyId ?? "", page, size],
        queryFn: () => axiosRequest.get(API_ROUTES.receptionists.activity, {
            params: { receptionist_id: receptionistId, property_id: propertyId, page, size },
        }),
    });
    return { ...query, activity: unwrap(query.data) as Paged<ActivityEntry> | undefined };
}

export function GetApprovals(params: { status?: RequestStatus | ""; page: number; size?: number }, enabled = true) {
    const { status, page, size = 20 } = params;
    const query = useQuery({
        queryKey: [ReceptionistKeys.approvals, status ?? "", page, size],
        queryFn: () => axiosRequest.get(API_ROUTES.receptionists.approvals, {
            params: { status: status || undefined, page, size },
        }),
        enabled,
        refetchOnWindowFocus: true,
    });
    return { ...query, approvals: unwrap(query.data) as Paged<ChangeRequest> | undefined };
}

export function GetApproval(id?: string) {
    const query = useQuery({
        queryKey: [ReceptionistKeys.approval, id],
        queryFn: () => axiosRequest.get(API_ROUTES.receptionists.approval(id!)),
        enabled: !!id,
    });
    return { ...query, approval: unwrap(query.data) as ChangeRequest | undefined };
}

const useInvalidateApprovals = () => {
    const queryClient = useQueryClient();
    return () => {
        queryClient.invalidateQueries({ queryKey: [ReceptionistKeys.approvals] });
        queryClient.invalidateQueries({ queryKey: [ReceptionistKeys.approval] });
        queryClient.invalidateQueries({ queryKey: [ReceptionistKeys.activity] });
        queryClient.invalidateQueries({ queryKey: [ReceptionistKeys.list] });
    };
};

export function ApproveChange() {
    const invalidate = useInvalidateApprovals();
    return useMutation({
        mutationFn: async (id: string) =>
            unwrap(await axiosRequest.post(API_ROUTES.receptionists.approve(id))) as ChangeRequest,
        onSuccess: invalidate,
    });
}

export function DeclineChange() {
    const invalidate = useInvalidateApprovals();
    return useMutation({
        mutationFn: async ({ id, note }: { id: string; note?: string }) =>
            unwrap(await axiosRequest.post(API_ROUTES.receptionists.decline(id), { note: note || null })) as ChangeRequest,
        onSuccess: invalidate,
    });
}

// ---------------------------------------------------------------------------
// Receptionist
// ---------------------------------------------------------------------------

export function GetMyChangeRequests(params: { status?: RequestStatus | ""; page: number; size?: number }) {
    const { status, page, size = 20 } = params;
    const query = useQuery({
        queryKey: [ReceptionistKeys.myRequests, status ?? "", page, size],
        queryFn: () => axiosRequest.get(API_ROUTES.receptionists.myRequests, {
            params: { status: status || undefined, page, size },
        }),
    });
    return { ...query, requests: unwrap(query.data) as Paged<ChangeRequest> | undefined };
}

export function WithdrawChange() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => axiosRequest.post(API_ROUTES.receptionists.withdraw(id)),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: [ReceptionistKeys.myRequests] }),
    });
}

export function ResubmitChange() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => axiosRequest.post(API_ROUTES.receptionists.resubmit(id)),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: [ReceptionistKeys.myRequests] }),
    });
}

// ---------------------------------------------------------------------------
// Invitation (no session yet)
// ---------------------------------------------------------------------------

export interface Invitation {
    owner_name: string;
    name: string;
    phone: string | null;
    needs_password: boolean;
    property_count: number;
    expires_at: string | null;
}

export function GetInvitation(token?: string | null) {
    const query = useQuery({
        queryKey: [ReceptionistKeys.invitation, token],
        queryFn: () => axiosRequest.get(API_ROUTES.receptionists.invitation(token!)),
        enabled: !!token,
        retry: false,
    });
    return { ...query, invitation: unwrap(query.data) as Invitation | undefined };
}

export function SendInvitationCode() {
    return useMutation({
        mutationFn: async (token: string) =>
            unwrap(await axiosRequest.post(API_ROUTES.receptionists.invitationCode(token))) as {
                phone: string | null;
                resend_after_seconds: number;
            },
    });
}

export function AcceptInvitation() {
    return useMutation({
        mutationFn: async ({ token, code, password }: { token: string; code: string; password?: string }) =>
            unwrap(await axiosRequest.post(API_ROUTES.receptionists.acceptInvitation(token), {
                code,
                ...(password ? { password } : {}),
            })),
    });
}
