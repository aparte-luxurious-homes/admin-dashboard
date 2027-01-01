"use client";

import { Suspense, useState } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useDispatch } from "react-redux";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "react-hot-toast";
import Cookies from "js-cookie";

import Loader from "@/src/components/loader";
import { setAuthCookie } from "@/src/hooks/useAuth";
import { getApiErrorMessage } from "@/src/lib/apiError";
import { syncReceptionistMode } from "@/src/lib/receptionist";
import { PAGE_ROUTES } from "@/src/lib/routes/page_routes";
import { setUser } from "@/src/lib/slices/authSlice";
import {
  AcceptInvitation,
  GetInvitation,
  SendInvitationCode,
} from "@/src/lib/request-handlers/receptionistsMgt";

/**
 * Accepting a receptionist invitation (api-v1 services/receptionists): the
 * code texted to the phone on the invitation proves it is theirs, and an
 * account that never had a password of its own sets one. Accepting signs
 * them in, so they land on their owner's front desk.
 */
function AcceptInvitationView() {
  const params = useSearchParams();
  const token = params.get("token");
  const router = useRouter();
  const dispatch = useDispatch();
  const queryClient = useQueryClient();

  const { invitation, isLoading, isError, error } = GetInvitation(token);
  const sendCode = SendInvitationCode();
  const accept = AcceptInvitation();

  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const onSendCode = async () => {
    if (!token) return;
    try {
      const sent = await sendCode.mutateAsync(token);
      setCodeSentTo(sent.phone ?? invitation?.phone ?? "your phone");
      toast.success("Code sent.");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "We couldn't send the code. Try again in a minute."));
    }
  };

  const onAccept = async () => {
    if (!token) return;
    if (code.trim().length < 4) return toast.error("Enter the code we texted you.");
    if (invitation?.needs_password) {
      if (password.length < 8) return toast.error("Choose a password of at least 8 characters.");
      if (password !== confirm) return toast.error("The passwords don't match.");
    }
    try {
      const result = await accept.mutateAsync({
        token,
        code: code.trim(),
        password: invitation?.needs_password ? password : undefined,
      });
      // Whoever was signed in on this browser before is signed out first.
      Cookies.remove("networkRole");
      setAuthCookie(result.authorization.token);
      syncReceptionistMode(result.user);
      dispatch(setUser(result.user));
      queryClient.clear();
      queryClient.setQueryData(["authUser"], result.user);
      toast.success(`Welcome. You are now ${invitation?.owner_name}'s receptionist.`);
      router.replace(PAGE_ROUTES.dashboard.base);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "That didn't work. Check the code and try again."));
    }
  };

  const shell = (children: React.ReactNode) => (
    <div className="min-h-dvh flex items-center justify-center bg-gray-50 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 sm:p-8 shadow-sm border border-gray-100">
        <Image src="/svg/logo.svg" alt="Aparte" width={48} height={48} className="mb-6" />
        {children}
      </div>
    </div>
  );

  if (!token) {
    return shell(
      <p className="text-sm text-gray-700">
        This page needs the link from your invitation. Open the link the owner sent you.
      </p>,
    );
  }
  if (isLoading) return <Loader message="Opening your invitation..." />;
  if (isError || !invitation) {
    return shell(
      <>
        <h1 className="text-lg font-semibold text-gray-900">This invitation can&apos;t be used</h1>
        <p className="mt-2 text-sm text-gray-600">
          {getApiErrorMessage(error, "The link is not valid any more. Ask the owner to send a new one.")}
        </p>
      </>,
    );
  }

  return shell(
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-gray-900">
          {invitation.owner_name} added you as a receptionist
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          You&apos;ll handle bookings for {invitation.property_count === 1 ? "one property" : `${invitation.property_count} properties`}{" "}
          and see only what {invitation.owner_name} gives you access to. You can never see or move their money.
        </p>
      </div>

      {!codeSentTo ? (
        <div className="space-y-3">
          <p className="text-sm text-gray-700">
            First, confirm it&apos;s you. We&apos;ll text a code to {invitation.phone ?? "your phone"}.
          </p>
          <button
            type="button"
            onClick={onSendCode}
            disabled={sendCode.isPending}
            className="w-full h-11 rounded-lg bg-primary text-white text-sm font-semibold hover:bg-primary/90 disabled:opacity-60"
          >
            {sendCode.isPending ? "Sending..." : "Text me the code"}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <label className="block">
            <span className="text-xs font-semibold text-gray-600">Code sent to {codeSentTo}</span>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              className="mt-1 w-full h-11 px-3 tracking-[0.4em] text-center text-lg border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/20 outline-none"
              placeholder="000000"
            />
          </label>
          {invitation.needs_password && (
            <>
              <label className="block">
                <span className="text-xs font-semibold text-gray-600">Choose a password</span>
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                  className="mt-1 w-full h-11 px-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/20 outline-none"
                  placeholder="At least 8 characters"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-gray-600">Type it again</span>
                <input
                  type={showPassword ? "text" : "password"}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  autoComplete="new-password"
                  className="mt-1 w-full h-11 px-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary/20 outline-none"
                />
              </label>
              <label className="flex items-center gap-2 text-xs text-gray-600">
                <input type="checkbox" checked={showPassword} onChange={(e) => setShowPassword(e.target.checked)} />
                Show password
              </label>
            </>
          )}
          {!invitation.needs_password && (
            <p className="text-xs text-gray-500">
              You already have an Aparte account. Next time, sign in to the dashboard with your usual
              email or phone and password.
            </p>
          )}
          <button
            type="button"
            onClick={onAccept}
            disabled={accept.isPending}
            className="w-full h-11 rounded-lg bg-primary text-white text-sm font-semibold hover:bg-primary/90 disabled:opacity-60"
          >
            {accept.isPending ? "Accepting..." : "Accept and start"}
          </button>
          <button
            type="button"
            onClick={onSendCode}
            disabled={sendCode.isPending}
            className="w-full text-xs text-primary underline disabled:opacity-60"
          >
            Send the code again
          </button>
        </div>
      )}
    </div>,
  );
}

export default function ReceptionistInvitePage() {
  return (
    <Suspense fallback={<Loader message="Opening your invitation..." />}>
      <AcceptInvitationView />
    </Suspense>
  );
}
