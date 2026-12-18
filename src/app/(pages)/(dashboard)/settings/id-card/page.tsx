"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import BreadCrumb from "@/src/components/breadcrumb";
import Loader from "@/src/components/loader";
import IdCardSettingsView from "@/src/components/id-card-mgt/IdCardSettingsView";
import { useAuth } from "@/src/hooks/useAuth";
import { UserRole } from "@/src/lib/enums";

/** Agent ID card settings. SUPER_ADMIN and ADMIN (credentials.manage_card). */
export default function IdCardSettingsPage() {
  const router = useRouter();
  const { user, isFetching } = useAuth();
  const canManage = user?.role === UserRole.SUPER_ADMIN || user?.role === UserRole.ADMIN;

  // The settings card is hidden for everyone else; a typed URL still has to refuse.
  useEffect(() => {
    if (!isFetching && user && !canManage) {
      toast.error("Only admins can change agent ID card settings.");
      router.replace("/settings");
    }
  }, [isFetching, user, canManage, router]);

  if (isFetching || !user) return <Loader message="Loading settings..." />;
  if (!canManage) return null;

  return (
    <div className="p-[20px] mx-5 mt-5 border border-[#D9D9D9] rounded-[15px] bg-white shadow-md min-h-[calc(100vh-150px)]">
      <BreadCrumb description="" active="Agent ID cards" link_one="/settings" link_one_name="Settings" />
      <h3 className="mt-2 mb-6 font-semibold">Agent ID cards</h3>
      <IdCardSettingsView />
    </div>
  );
}
