import ApprovalsView from "@/src/components/receptionists/ApprovalsView";
import { ProtectedRoute } from "@/src/components/shared/ProtectedRoute";
import { UserRole } from "@/src/lib/enums";

export default function ReceptionistApprovalsPage() {
  return (
    <ProtectedRoute allowedRoles={[UserRole.OWNER]}>
      <ApprovalsView />
    </ProtectedRoute>
  );
}
