import { Link } from "react-router";

export default function ForVendors() {
  return (
    <section>
      <h2>List your classes on Hobbyo</h2>
      <p>
        Studios, private teachers and event organisers can apply to offer their
        activities to parents in Ahmedabad. We review every application before it goes
        live.
      </p>
      <p>
        <Link className="button primary" to="/become-a-vendor">Apply as a vendor</Link>
      </p>
    </section>
  );
}
