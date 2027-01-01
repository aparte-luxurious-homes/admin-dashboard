import MyRequestsView from "@/src/components/receptionists/MyRequestsView";

// A receptionist's own change requests. The API answers only for an active
// receptionist; anyone else gets a 403 from it.
export default function MyChangeRequestsPage() {
  return <MyRequestsView />;
}
