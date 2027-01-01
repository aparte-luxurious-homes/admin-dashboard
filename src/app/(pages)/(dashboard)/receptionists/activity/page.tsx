import ActivityView from "@/src/components/receptionists/ActivityView";
import { ProtectedRoute } from "@/src/components/shared/ProtectedRoute";
import { UserRole } from "@/src/lib/enums";

export default function ReceptionistActivityPage() {
  return (
    <ProtectedRoute allowedRoles={[UserRole.OWNER]}>
      <ActivityView />
    </ProtectedRoute>
  );
}
