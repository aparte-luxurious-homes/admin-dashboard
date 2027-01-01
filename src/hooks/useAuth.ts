"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useDispatch, useSelector } from "react-redux";
import Cookies from "js-cookie";
import axiosRequest from "@/lib/api";
import { setUser, clearUser } from "@/lib/slices/authSlice";
import { useEffect } from "react";
import { API_ROUTES } from "../lib/routes/endpoints";
import { ILoginResponse, IUser, IBaseResponse } from "../lib/types";
import { useRouter } from "next/navigation";
import { PAGE_ROUTES } from "../lib/routes/page_routes";
import { RootState } from "../lib/store";
import { UserRole } from "../lib/enums";
import { isReceptionist, syncReceptionistMode } from "../lib/receptionist";

/**
 * A guest account is let in only as a receptionist with active access. Paused
 * access is refused with the reason (the owner can resume it); a plain guest
 * gets the account-switch offer, as before.
 */
const assertDashboardAccount = (user: IUser, token: string): void => {
  if (user.role !== UserRole.GUEST) return;
  if (isReceptionist(user)) {
    if (user.receptionist!.status === "PAUSED") {
      throw new Error(
        "The owner has paused your receptionist access. Ask them to resume it."
      );
    }
    if (!user.receptionist!.owner?.active) {
      throw new Error(
        "The owner's account is not active, so receptionist access is unavailable."
      );
    }
    return;
  }
  throw new GuestAccountError(token, user);
};


/**
 * Sign-in reached a GUEST account. Guests can't use the dashboard, but a guest
 * is often really a host or an agent whose account got the wrong type (a
 * signup that never asked, a first Google sign-in, an account a booking
 * created). So this carries the session instead of a dead end: the login page
 * offers to switch the account (POST /profile/account-type) using `token`,
 * which is held in memory only; no cookie is ever set for a guest.
 */
export class GuestAccountError extends Error {
  constructor(public readonly token: string, public readonly user: IUser) {
    super("This is a guest account.");
    this.name = "GuestAccountError";
  }
}

/** Store the session cookie the dashboard reads on every request. */
export const setAuthCookie = (token: string) => {
  // Secure cookies only over HTTPS; the shared domain only on aparte.ng.
  const isProduction = window.location.protocol === "https:";
  const hostname = window.location.hostname;
  const domain = hostname.includes("aparte.ng") ? ".aparte.ng" : undefined;

  const cookieOptions: any = {
    expires: 7,
    secure: isProduction,
    sameSite: "Lax" as const,
    path: "/",
  };
  if (domain) cookieOptions.domain = domain;

  Cookies.set("token", token, cookieOptions);

  // Some browsers refuse the shared domain; fall back to this host only.
  if (!Cookies.get("token") && domain) {
    const fallbackOptions = { ...cookieOptions };
    delete fallbackOptions.domain;
    Cookies.set("token", token, fallbackOptions);
  }
};

// 🔹 Fetch User & Sync with Redux
export const fetchUser = async (): Promise<IUser> => {
  const response = await axiosRequest.get("/profile");
  const user = response.data.data;
  syncReceptionistMode(user);

  if (user.role === UserRole.GUEST && !(isReceptionist(user) && user.receptionist.status === "ACTIVE")) {
    Cookies.remove("token");
    // Zone standing is per-account. Leaving this behind lets the next agent to
    // log in on this browser inherit a former lead's zone navigation.
    Cookies.remove("networkRole");
    window.location.href = PAGE_ROUTES.auth.login;
    throw Error("Access Denied: This admin platform is restricted to authorized personnel only. If you believe this is an error, please contact support.");
  }

  return user;
};

export const useAuth = () => {
  const dispatch = useDispatch();
  const user = useSelector((state: RootState) => state.auth.user); 
  const token = Cookies.get("token");

  // Debug: Log all cookies
  useEffect(() => {
    const allCookies = document.cookie;
  }, [token]);

  const { data, isFetching, error } = useQuery({
    queryKey: ["authUser"],
    queryFn: fetchUser,
    refetchInterval: 1000 * 60 * 5, // 5 minutes
    retry: 1, // Retry once on failure
    retryDelay: 1000, // Wait 1 second before retry
    enabled: !!token && !user, // Only fetch if token exists and we don't have user data yet
    staleTime: 1000 * 60 * 5, // Consider data fresh for 5 minutes
  });

  // Sync Redux only if data exists and is different from the current user
  useEffect(() => {
    if (data && data.id && data.id !== user?.id) {
      // console.log('[useAuth] Setting user in Redux:', data.email);
      dispatch(setUser(data));
    }
  }, [data, dispatch, user]);

  // Log errors but don't crash - let the persisted Redux user data work
  useEffect(() => {
    if (error && !user) {
      console.error('[useAuth] Failed to fetch user profile:', error);
    }
  }, [error, user]);

  // Log current auth state
  useEffect(() => {
    // console.log('[useAuth] Current state - User:', user?.email || 'None', 'Token:', !!token, 'Fetching:', isFetching);
  }, [user, token, isFetching]);

  return { user, isFetching };
};

// 🔹 Login Mutation
export const useLogin = () => {
  const queryClient = useQueryClient();
  const dispatch = useDispatch();
  const router = useRouter();

  return useMutation({
    mutationFn: async (credentials: { email: string; password: string }) => {
      const response = await axiosRequest.post<IBaseResponse<ILoginResponse> | ILoginResponse>(
        "/auth/login",
        credentials
      );

      const raw = response.data as any;
      const payload: ILoginResponse = raw?.data?.user ? raw.data : raw;

      if (!payload?.user || !payload?.authorization) {
        throw new Error("Invalid login response from server");
      }

      // A guest never gets a dashboard session, but may switch the account
      // type; the login page catches this and offers it. A receptionist is
      // the exception (src/lib/receptionist.ts).
      assertDashboardAccount(payload.user, payload.authorization.token);

      // An unapproved agent still logs in. AgentAccessGate tells them about
      // KYC once they are signed in; refusing here read as "wrong password".

      setAuthCookie(payload.authorization.token);
      syncReceptionistMode(payload.user);
      return payload.user;
    },
    onSuccess: async (user) => {
      // console.log('[useLogin] Login successful, setting user:', user.email);

      // Verify token is still there before proceeding
      const tokenCheck = Cookies.get("token");
      // console.log('[useLogin] Token check before state update:', tokenCheck ? 'Token exists' : 'ERROR: Token missing!');

      // Update state before navigation
      dispatch(setUser(user));
      queryClient.setQueryData(["authUser"], user);

      // console.log('[useLogin] State updated, waiting for persistence...');

      // Small delay to ensure state is persisted
      await new Promise(resolve => setTimeout(resolve, 200));

      // Final token verification before navigation
      const finalTokenCheck = Cookies.get("token");
      // console.log('[useLogin] Final token check before navigation:', finalTokenCheck ? 'Token exists' : 'ERROR: Token missing!');
      // console.log('[useLogin] All cookies before navigation:', document.cookie);

      // console.log('[useLogin] Navigating to dashboard...');

      // Use replace instead of push to prevent back navigation to login
      router.replace(PAGE_ROUTES.dashboard.base);
    },
    onError: (error: any) => {
      // Remove token if there's an error
      // console.log('[useLogin] Login error, removing token');
      Cookies.remove("token");
    // Zone standing is per-account. Leaving this behind lets the next agent to
    // log in on this browser inherit a former lead's zone navigation.
    Cookies.remove("networkRole");
      // console.error('[useLogin] Login failed:', error);
    }
  });
};

/** What POST /auth/phone/request-otp answers with. */
export interface PhoneOtpRequestResult {
  phone: string | null;
  phoneMasked: string | null;
  resendAfterSeconds: number;
}

// 🔹 Phone-OTP request: send (or resend) the SMS code for a sign-in challenge.
// With `phone`, the challenge also sets or changes the number on the account
// first; that is how someone with no number on file, or a wrong one, gets in.
export const useRequestPhoneOtp = () => {
  return useMutation({
    mutationFn: async ({ challenge, phone }: { challenge: string; phone?: string }): Promise<PhoneOtpRequestResult> => {
      const response = await axiosRequest.post(API_ROUTES.auth.requestPhoneOtp, {
        challenge,
        ...(phone ? { phone } : {}),
      });
      const data = response.data?.data ?? response.data ?? {};
      return {
        phone: data.phone ?? null,
        phoneMasked: data.phoneMasked ?? data.phone_masked ?? null,
        resendAfterSeconds: Number(data.resendAfterSeconds ?? data.resend_after_seconds ?? 60) || 0,
      };
    },
  });
};

// 🔹 Phone-OTP verify (completes login, mirrors useLogin's onSuccess)
export const useVerifyPhoneOtp = () => {
  const queryClient = useQueryClient();
  const dispatch = useDispatch();
  const router = useRouter();

  return useMutation({
    mutationFn: async ({ challenge, otp }: { challenge: string; otp: string }) => {
      const response = await axiosRequest.post<IBaseResponse<ILoginResponse> | ILoginResponse>(
        API_ROUTES.auth.verifyPhoneOtp,
        { challenge, otp }
      );

      const raw = response.data as any;
      const payload: ILoginResponse = raw?.data?.user ? raw.data : raw;

      if (!payload?.user || !payload?.authorization) {
        throw new Error("Invalid verify response from server");
      }

      assertDashboardAccount(payload.user, payload.authorization.token);

      setAuthCookie(payload.authorization.token);
      syncReceptionistMode(payload.user);
      return payload.user;
    },
    onSuccess: async (user) => {
      dispatch(setUser(user));
      queryClient.setQueryData(["authUser"], user);
      await new Promise((resolve) => setTimeout(resolve, 200));
      router.replace(PAGE_ROUTES.dashboard.base);
    },
    onError: () => {
      // Don't remove the cookie here — the user just hasn't completed verification
      // yet. They may retry the OTP. The login mutation already cleared any stale
      // token before this flow began.
    },
  });
};

// 🔹 Logout Mutation
export const useLogout = () => {
  const queryClient = useQueryClient();
  const dispatch = useDispatch();

  return useMutation({
    mutationFn: async () => {
      await axiosRequest.post("/auth/logout");
      Cookies.remove("token");
    // Zone standing is per-account. Leaving this behind lets the next agent to
    // log in on this browser inherit a former lead's zone navigation.
    Cookies.remove("networkRole");
    },
    onSuccess: () => {
      dispatch(clearUser());
      syncReceptionistMode(null);
      queryClient.setQueryData(["authUser"], null);
      // Redirect to login after logout
      window.location.href = PAGE_ROUTES.auth.login;
    },
  });
};
