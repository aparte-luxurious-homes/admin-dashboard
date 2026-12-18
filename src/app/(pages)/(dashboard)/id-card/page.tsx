"use client";

import { Icon } from "@iconify/react";
import MyIdCardView from "@/src/components/id-card-mgt/MyIdCardView";
import { useAuth } from "@/src/hooks/useAuth";
import { UserRole } from "@/src/lib/enums";

/**
 * The agent's temporary ID card. Agents only: the nav entry and the dashboard
 * layout already keep everyone else out; this guard covers a role the layout
 * does not know about yet.
 */
export default function IdCardPage() {
  const { user } = useAuth();
  const isAgent = (user?.role as UserRole | undefined) === UserRole.AGENT;

  return (
    <div className="p-[20px] mx-5 mt-5 border border-[#D9D9D9] rounded-[15px] bg-white shadow-md min-h-[calc(100vh-150px)]">
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-gray-900">ID Card</h1>
        <p className="text-sm text-gray-500 mt-1">
          Your temporary Aparte agent ID. Show it to guests and property owners; anyone can check
          it by scanning the QR code.
        </p>
      </div>

      {isAgent ? (
        <MyIdCardView />
      ) : (
        <div className="rounded-2xl border border-gray-100 p-8 text-center max-w-md">
          <Icon icon="lucide:id-card" width={28} className="mx-auto text-gray-400" />
          <p className="mt-3 text-gray-700">ID cards are for Aparte agents.</p>
        </div>
      )}
    </div>
  );
}
