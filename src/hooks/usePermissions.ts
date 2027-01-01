"use client";

import { useMemo } from "react";
import { UserRole } from "@/lib/enums";
import { useAuth } from "./useAuth";
import { GetRolePermissions } from "@/src/lib/request-handlers/permissionsMgt";
import { Permission } from "@/src/lib/types/permissions";
import {
    RECEPTIONIST_PERMISSIONS as RP,
    ReceptionistPermission,
    deskCan as deskCanFor,
    effectiveRole,
    isReceptionist as isReceptionistUser,
    receptionistOf,
} from "@/src/lib/receptionist";

export const usePermissions = () => {
    const { user } = useAuth();
    // A receptionist sees the owner's screens (src/lib/receptionist.ts), so
    // every role check below reads OWNER for them, then the owner's switches
    // narrow it. The API enforces the same switches; these only hide what
    // would be refused.
    const role = effectiveRole(user) as UserRole | undefined;
    const isReceptionist = isReceptionistUser(user);
    const receptionist = receptionistOf(user);
    const deskCan = (permission: ReceptionistPermission) => deskCanFor(user, permission);

    const isSuperAdmin = role === UserRole.SUPER_ADMIN;
    const isAdminRole = [
        UserRole.SUPER_ADMIN,
        UserRole.ADMIN,
        UserRole.OPERATIONS_ADMIN,
        UserRole.SUPPORT_ADMIN,
    ].includes(role as UserRole);
    const isAdmin = isAdminRole;
    // isAdmin above includes SUPPORT_ADMIN, who is read-only on properties.
    // Destructive property actions mirror the API's PROPERTY_DESTRUCTIVE_ROLES
    // (services/properties/services.py) exactly — do not swap in isAdmin here.
    const isPropertyDestructiveRole = [
        UserRole.SUPER_ADMIN,
        UserRole.ADMIN,
        UserRole.OPERATIONS_ADMIN,
    ].includes(role as UserRole);
    // Merchant (Paystack/Monnify) balances are company treasury. Reported
    // 2026-09-04: the card rendered for the whole isAdminRole set, putting
    // the available balance in front of operations and support/sales staff.
    // Mirrors the API grant (statistics.gateway_balances: ADMIN + SUPER_ADMIN
    // + ANALYST) minus ANALYST, who has no dashboard card by design.
    const canViewGatewayBalances = [
        UserRole.SUPER_ADMIN,
        UserRole.ADMIN,
    ].includes(role as UserRole);
    // Flexible payments monitoring: mirrors the API's payment_plans.view /
    // .manage grants (services/permissions/service.py). SUPPORT_ADMIN is not
    // in it, and owners and agents read a plan on the booking but never act on
    // a guest's invitations.
    const canManagePaymentPlans = [
        UserRole.SUPER_ADMIN,
        UserRole.ADMIN,
        UserRole.OPERATIONS_ADMIN,
    ].includes(role as UserRole);
    const isAgent = role === UserRole.AGENT;
    const isOwner = role === UserRole.OWNER;
    const isStaff = isAdmin || isAgent || isOwner;

    // Module Access (synchronous, role-based — render nav links instantly without
    // waiting on a network round-trip)
    const canViewDashboard = isStaff;
    const canViewProperties = isStaff;
    const canViewBookings = isStaff;
    // Money and the owner's other business are never a receptionist's.
    const canViewTransactions = isStaff && !isReceptionist;
    const canViewUsers = isAdmin;
    const canViewAuditLogs = isAdmin;
    const canViewSettings = isAdmin;
    const canViewReviews = (isAdmin || isStaff) && !isReceptionist;
    const canViewReferrals = isAdmin || isAgent;
    const canViewDisputes = (isAdmin || isOwner || isAgent) && !isReceptionist;
    const canViewRolesPermissions = isAdmin;

    // Specific Actions
    const canCreateProperty = isStaff && deskCan(RP.addProperties);
    // Specific ownership check happens on backend/detail view
    const canEditProperty = isStaff && (deskCan(RP.editListing) || deskCan(RP.editPrices));
    const canDeleteProperty = isPropertyDestructiveRole;
    const canDeleteUnit = isSuperAdmin;
    const canDeleteBooking = isSuperAdmin;
    const canDeleteUser = isSuperAdmin;
    const canVerifyProperty = isAdmin || isAgent;

    const canManageBookings = isStaff;
    const canCancelBooking = (isAdmin || isOwner || isAgent) && deskCan(RP.requestCancellations);

    const canManageFinances = isAdmin; // Withdrawals etc.
    const canFlagReview = isAdmin;
    const canRemoveReview = isSuperAdmin; // Moderation purge restricted to SUPER_ADMIN
    const canManageDisputes = isAdmin; // Admin can resolve, update status etc.
    const canRaiseDispute = isOwner && !isReceptionist; // Owners can raise disputes after checkout

    // Front-desk actions. True for everyone the role checks above already
    // allow, narrowed for a receptionist to the owner's switches.
    const canCheckInOut = deskCan(RP.checkInOut);
    const canRespondToRequests = deskCan(RP.respondToRequests);
    const canCreateOfflineBooking = deskCan(RP.createOfflineBookings);
    const canCreateOnlineBooking = deskCan(RP.createOnlineBookings);
    const canCreateBooking = canCreateOfflineBooking || canCreateOnlineBooking;
    const canEditCalendar = deskCan(RP.editCalendar);
    const canEditPrices = deskCan(RP.editPrices);
    const canEditListing = deskCan(RP.editListing);
    const canAddUnits = deskCan(RP.addUnits) || deskCan(RP.addProperties);
    const canViewEarnings = deskCan(RP.viewEarnings);

    // Granular permissions (async, DB-backed). Mirrors backend behavior at
    // services/permissions/service.py::user_has_permission — SUPER_ADMIN is
    // always allowed; everyone else must have the named permission assigned to
    // their role. Cached for 5 minutes to match the backend TTL cache.
    // Not for a receptionist: the role list is the owner's, which the API
    // only shows to staff, and nothing a receptionist sees reads it.
    const rolePermsQuery = GetRolePermissions(role, !!role && !isReceptionist);
    const permissionsData = rolePermsQuery.data?.permissions;
    const permissionsLoading = rolePermsQuery.isLoading;

    const permissions: Permission[] = useMemo(
        () => permissionsData ?? [],
        [permissionsData]
    );
    const permissionNameSet = useMemo(
        () => new Set(permissions.map((p) => p.name)),
        [permissions]
    );

    const hasPermission = (name: string): boolean => {
        if (isSuperAdmin) return true;
        return permissionNameSet.has(name);
    };

    return {
        role,
        isSuperAdmin,
        isAdmin,
        canViewGatewayBalances,
        isAgent,
        isOwner,
        isStaff,

        // Permission flags (synchronous, role-based)
        canViewDashboard,
        canViewProperties,
        canViewBookings,
        canViewTransactions,
        canViewUsers,
        canViewAuditLogs,
        canViewSettings,
        canViewReviews,
        canViewReferrals,
        canViewDisputes,
        canViewRolesPermissions,

        canCreateProperty,
        canEditProperty,
        canDeleteProperty,
        canDeleteUnit,
        canDeleteBooking,
        canDeleteUser,
        canVerifyProperty,

        canManageBookings,
        canManagePaymentPlans,
        canCancelBooking,
        canManageFinances,
        canFlagReview,
        canRemoveReview,
        canManageDisputes,
        canRaiseDispute,

        // Receptionist mode
        isReceptionist,
        receptionist,
        deskCan,
        canCheckInOut,
        canRespondToRequests,
        canCreateOfflineBooking,
        canCreateOnlineBooking,
        canCreateBooking,
        canEditCalendar,
        canEditPrices,
        canEditListing,
        canAddUnits,
        canViewEarnings,

        // Granular (async, DB-backed)
        permissions,
        permissionsLoading,
        hasPermission,
    };
};
