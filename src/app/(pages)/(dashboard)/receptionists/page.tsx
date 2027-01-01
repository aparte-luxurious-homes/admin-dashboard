import ReceptionistsView from "@/src/components/receptionists/ReceptionistsView";
import { ProtectedRoute } from "@/src/components/shared/ProtectedRoute";
import { UserRole } from "@/src/lib/enums";

// An owner's front desk (api-v1 services/receptionists). A receptionist sees
// their owner's role, so layouts/dashboard.tsx keeps them off this page.
export default function ReceptionistsPage() {
  return (
    <ProtectedRoute allowedRoles={[UserRole.OWNER]}>
      <ReceptionistsView />
    </ProtectedRoute>
  );
}
