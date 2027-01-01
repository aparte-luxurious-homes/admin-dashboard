"use client";

import { useAuth } from "@/hooks/useAuth";
import { UserRole } from "@/lib/enums";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { PAGE_ROUTES } from "@/lib/routes/page_routes";
import Loader from "@/components/loader";
import { effectiveRole } from "@/lib/receptionist";

interface ProtectedRouteProps {
    children: React.ReactNode;
    allowedRoles?: UserRole[];
}

export const ProtectedRoute = ({ children, allowedRoles }: ProtectedRouteProps) => {
    const { user, isFetching } = useAuth();
    const router = useRouter();
    // A receptionist passes where their owner would (src/lib/receptionist.ts).
    const role = effectiveRole(user) as UserRole;

    useEffect(() => {
        if (!isFetching && !user) {
            router.replace(PAGE_ROUTES.auth.login);
        } else if (!isFetching && user && allowedRoles && !allowedRoles.includes(role)) {
            router.replace(PAGE_ROUTES.dashboard.base);
        }
    }, [user, isFetching, router, allowedRoles, role]);

    if (isFetching || !user) {
        return <Loader message="Verifying access..." />;
    }

    if (allowedRoles && !allowedRoles.includes(role)) {
        return null;
    }

    return <>{children}</>;
};
