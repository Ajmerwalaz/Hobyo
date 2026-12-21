import { useAuth } from "../authContext";
import VendorApply from "../VendorApply";

export default function BecomeVendor() {
  const { token, reloadMe } = useAuth();
  if (!token) return null;

  return (
    <>
      <VendorApply token={token} />
      <p>
        Already approved? <button onClick={reloadMe}>Refresh my access</button>
      </p>
    </>
  );
}
