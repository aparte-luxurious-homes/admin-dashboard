'use client'

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import Cookies from "js-cookie";
import { PAGE_ROUTES } from "@/src/lib/routes/page_routes";
import { useSelector } from "react-redux";
import { RootState } from "@/src/lib/store";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
    const router = useRouter();
    const pathname = usePathname();
    const user = useSelector((state: RootState) => state.auth.user);

    useEffect(() => {
        // A receptionist invitation is opened by whoever it was sent to, often
        // on a browser someone else (the owner) is signed in on. It signs them
        // in itself, so it must not bounce to that other person's dashboard.
        if (pathname?.startsWith(PAGE_ROUTES.auth.receptionistInvite)) return;

        // Only redirect if BOTH token AND user data exist (from Redux persistence)
        const token = Cookies.get("token");
        
        // console.log('[AuthLayout] Checking auth:', { hasToken: !!token, hasUser: !!user, userId: user?.id });
        
        // Only redirect if we have valid user data (prevents loop)
        if (token && user && user.id) {
            // console.log('[AuthLayout] Valid auth detected, redirecting to dashboard');
            router.replace(PAGE_ROUTES.dashboard.base);
        }
    }, [router, user, pathname]);

    return (
        <main>
            {children}
        </main>
    );
};