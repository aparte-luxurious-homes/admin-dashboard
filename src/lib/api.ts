"use client";

import axios from "axios";
import Cookies from "js-cookie";
import toast from "react-hot-toast";
import { BASE_API_URL } from "./routes/endpoints";
import { PAGE_ROUTES } from "./routes/page_routes";
import {
  RECEPTIONIST_ACCESS_CODES,
  RECEPTIONIST_HEADER,
  receptionistModeOn,
  syncReceptionistMode,
} from "./receptionist";

const axiosRequest = axios.create({
  baseURL: BASE_API_URL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 30000, // Increased to 30 seconds
  timeoutErrorMessage: 'Request timed out'
});

// 🔹 Forceful normalization and token attachment
axiosRequest.interceptors.request.use((config) => {
  // 1. Ensure baseURL always has the correct prefix
  if (config.data instanceof FormData) {
    delete config.headers["Content-Type"];
  }
  if (config.baseURL && !config.baseURL.includes("/api/v")) {
    const base = config.baseURL.replace(/\/+$/, "");
    config.baseURL = base.endsWith("/api") ? `${base}/v1` : `${base}/api/v1`;
  }

  // 2. Ensure baseURL has NO trailing slash for consistent combination
  config.baseURL = config.baseURL?.replace(/\/+$/, "");

  // Ensure url always has a leading slash so Axios appends it correctly to baseURL
  if (config.url && !config.url.startsWith("/")) {
    config.url = `/${config.url}`;
  }

  if (process.env.NEXT_PUBLIC_NODE_ENV !== 'production') {
    console.log(`[Axios] Final Request URL: ${config.baseURL}${config.url}`);
  }

  // A request that names its own token keeps it. The guest-account switch at
  // login calls the API with the token it was just handed, before any cookie
  // is set; overwriting it with a leftover cookie would act on whichever
  // account last signed in on this browser.
  const token = Cookies.get("token");
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  // A receptionist works as their owner. The API only honours this on the
  // routes the owner opened for them (src/lib/receptionist.ts).
  if (receptionistModeOn() && !config.headers[RECEPTIONIST_HEADER]) {
    config.headers[RECEPTIONIST_HEADER] = "1";
  }
  // Strip empty query params like role=& is_verified=
  if (typeof config.url === 'string') {
    // Remove occurrences of ?role=& or &role=& (same for is_verified)
    config.url = config.url
      .replace(/([?&])(role|is_verified)=(&|$)/g, (match, sep, key, tail) => {
        // If another param follows, keep the separator; otherwise, drop the key completely
        return tail === '&' ? sep : '';
      })
      // Clean up any trailing ? or &
      .replace(/[?&]$/, '');
  }
  // Also sanitize params object if used
  if (config.params && typeof config.params === 'object') {
    Object.keys(config.params).forEach((k) => {
      const v = (config.params as any)[k];
      if (v === '' || v === undefined || v === null) {
        delete (config.params as any)[k];
      }
    });
  }
  return config;
});

// Flag to prevent multiple simultaneous redirects
let isRedirecting = false;

// Endpoints whose 401 means "wrong credential for this route", not "your
// session expired". They are authenticated by something other than the user's
// JWT, so a 401 here must surface to the caller instead of ending the session.
// The platform feature switches re-check the caller's own password and answer
// 401 when it is wrong; that must reach the confirmation dialog, not sign a
// super admin out mid-change.
const NON_SESSION_AUTH_PATHS = ['/jobs/', '/admin/platform/features/'];

// 🔹 Handle token expiration (401 errors) + PROFILE_INCOMPLETE (403) redirects
// A receptionist's change that waits for the owner comes back 202. Every edit
// form then says "updated successfully", which would be untrue: nothing has
// changed yet. Rather than teach dozens of forms the 202, the approval notice
// is shown here and, for a few seconds after it, the forms' own success
// toasts are dropped. Only a 202 opens that window, and only receptionists
// ever get one, so nobody else's messages are touched.
const PENDING_TOAST_ID = "receptionist-pending-approval";
let pendingApprovalUntil = 0;
const originalSuccess = toast.success;
toast.success = ((message: any, options?: any) => {
  if (Date.now() < pendingApprovalUntil && options?.id !== PENDING_TOAST_ID) {
    return options?.id ?? PENDING_TOAST_ID;
  }
  return originalSuccess(message, options);
}) as typeof toast.success;

axiosRequest.interceptors.response.use(
  (response) => {
    if (response.status === 202 && response.data?.data?.pending_approval) {
      pendingApprovalUntil = Date.now() + 4000;
      originalSuccess(
        response.data?.message || "Sent to the owner for approval.",
        { id: PENDING_TOAST_ID, duration: 6000 }
      );
    }
    return response;
  },
  async (error) => {
    // A receptionist whose access was paused or ended: leave the dashboard,
    // and say why on the login page. Their own account is untouched.
    if (error.response?.status === 403) {
      const detail = error.response?.data?.detail;
      const code = typeof detail === "object" ? detail?.code : undefined;
      if (code && RECEPTIONIST_ACCESS_CODES.has(code) && !isRedirecting) {
        isRedirecting = true;
        Cookies.remove("token");
        syncReceptionistMode(null);
        try {
          const { store } = await import("./store");
          const { clearUser } = await import("./slices/authSlice");
          store.dispatch(clearUser());
        } catch {
          // best effort
        }
        const reason = code === "RECEPTIONIST_ACCESS_PAUSED" ? "receptionist_paused" : "receptionist_ended";
        window.location.href = `${PAGE_ROUTES.auth.login}?reason=${reason}`;
        return Promise.reject(error);
      }
    }

    // PROFILE_INCOMPLETE — last-resort handler. Most call sites (property
    // create, booking-on-behalf) render an inline dialog, so the user
    // already has context. This interceptor only fires for stray fetches
    // that aren't wrapped by a page-level handler.
    if (error.response?.status === 403) {
      const detail = error.response?.data?.detail;
      const code = typeof detail === "object" ? detail?.code : undefined;
      if (code === "PROFILE_INCOMPLETE") {
        const currentPath =
          typeof window !== "undefined" ? window.location.pathname : "";
        if (!currentPath.startsWith("/settings/personal-info")) {
          try {
            const { default: toast } = await import("react-hot-toast");
            toast.error(
              detail?.message || "Please complete your profile to continue.",
              { duration: 5000 }
            );
          } catch {
            // toast import failed (very rare) — fall through to redirect
          }
          if (typeof window !== "undefined") {
            setTimeout(() => {
              window.location.href = "/settings/personal-info?from=incomplete";
            }, 600);
          }
        }
        return Promise.reject(error);
      }
    }

    if (error.response?.status === 401) {
      const currentPath = window.location.pathname;
      const requestUrl: string = error.config?.url || '';

      console.log('[Axios Interceptor] 401 error detected:', {
        path: currentPath,
        url: requestUrl,
      });

      // Avoid redirect loop on login route and don't logout for non-auth endpoints
      const onLoginRoute = currentPath.includes('/auth/login') || requestUrl.includes('/auth/login');

      // A 401 from these endpoints is NOT a session failure. They authenticate
      // with a credential other than the user's JWT (the /jobs/* routes take a
      // shared bearer token meant for Cloud Scheduler), so rejecting the
      // session token is the expected answer, not proof it expired. Without
      // this, one admin click on "Run remittance" cleared the cookie, wiped
      // Redux and bounced the user to login.
      const isNonSessionAuthEndpoint = NON_SESSION_AUTH_PATHS.some((p) =>
        requestUrl.includes(p)
      );

      if (isNonSessionAuthEndpoint) {
        console.log(
          '[Axios Interceptor] 401 from a non-session endpoint — surfacing to the caller, not logging out:',
          requestUrl
        );
        return Promise.reject(error);
      }

      // The phone gate: this account must confirm its phone number by SMS
      // before it can use the platform (the switch was turned on while it was
      // signed in). It is a deliberate forced logout, so the login page is told
      // why and shows a notice instead of looking like an expired session.
      const detail = error.response?.data?.detail;
      const phoneGate =
        detail && typeof detail === 'object' && detail.code === 'PHONE_VERIFICATION_REQUIRED';

      if (!onLoginRoute && !isRedirecting) {
        console.log('[Axios Interceptor] Token expired, clearing auth state and redirecting to login');

        // Set flag to prevent multiple redirects
        isRedirecting = true;

        // Clear token cookie
        Cookies.remove('token');
        Cookies.remove('networkRole');

        // Clear Redux state and React Query cache
        try {
          // Dynamically import to avoid circular dependencies
          const { store } = await import('./store');
          const { clearUser } = await import('./slices/authSlice');

          // Clear Redux auth state
          store.dispatch(clearUser());

          console.log('[Axios Interceptor] Redux state cleared');
        } catch (err) {
          console.error('[Axios Interceptor] Error clearing Redux state:', err);
        }

        // Clear React Query cache
        try {
          const { QueryClient } = await import('@tanstack/react-query');
          // Create a new query client instance to clear cache
          const queryClient = new QueryClient();
          queryClient.clear();

          console.log('[Axios Interceptor] React Query cache cleared');
        } catch (err) {
          console.error('[Axios Interceptor] Error clearing React Query cache:', err);
        }

        // Small delay to ensure state is cleared
        await new Promise(resolve => setTimeout(resolve, 100));

        // Redirect to login
        console.log('[Axios Interceptor] Redirecting to login page');
        window.location.href = phoneGate
          ? `${PAGE_ROUTES.auth.login}?reason=phone_verification`
          : PAGE_ROUTES.auth.login;
      } else if (onLoginRoute) {
        console.warn('[Axios Interceptor] 401 received while on login route or performing login - ignoring.');
      } else {
        console.warn('[Axios Interceptor] Already redirecting, skipping duplicate redirect');
      }
    }
    return Promise.reject(error);
  }
);

export default axiosRequest;
