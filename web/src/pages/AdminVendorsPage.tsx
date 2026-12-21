import { useAuth } from "../authContext";
import AdminVendors from "../AdminVendors";

export default function AdminVendorsPage() {
  const { token } = useAuth();
  if (!token) return null;
  return <AdminVendors token={token} />;
}
