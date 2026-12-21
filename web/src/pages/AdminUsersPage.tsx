import { useAuth } from "../authContext";
import AdminUsers from "../AdminUsers";

export default function AdminUsersPage() {
  const { token, can } = useAuth();
  if (!token) return null;
  return <AdminUsers token={token} canAssign={can("roles.assign")} />;
}
