import { BrowserRouter, Route, Routes } from "react-router";
import AuthProvider from "./AuthProvider";
import Layout from "./Layout";
import RequireAccess from "./RequireAccess";
import Account from "./pages/Account";
import AdminActivities from "./pages/AdminActivities";
import AdminCatalogue from "./pages/AdminCatalogue";
import AdminEvents from "./pages/AdminEvents";
import SubmitEvent from "./pages/SubmitEvent";
import AdminReviewActivities from "./pages/AdminReviewActivities";
import AdminSettings from "./pages/AdminSettings";
import AdminUsersPage from "./pages/AdminUsersPage";
import AdminVendorsPage from "./pages/AdminVendorsPage";
import BecomeVendor from "./pages/BecomeVendor";
import ForVendors from "./pages/ForVendors";
import Home from "./pages/Home";
import Login from "./pages/Login";
import MyChildren from "./pages/MyChildren";
import VendorBatches from "./pages/VendorBatches";
import VendorHome from "./pages/VendorHome";

export function AppRoutes() {
  return (
        <Routes>
          <Route element={<Layout />}>
            {/* Anyone */}
            <Route index element={<Home />} />
            <Route path="login" element={<Login />} />
            <Route path="for-vendors" element={<ForVendors />} />

            {/* Signed-in people */}
            <Route
              path="become-a-vendor"
              element={
                <RequireAccess>
                  <BecomeVendor />
                </RequireAccess>
              }
            />

            <Route
              path="my-children"
              element={
                <RequireAccess>
                  <MyChildren />
                </RequireAccess>
              }
            />

            <Route
              path="account"
              element={
                <RequireAccess>
                  <Account />
                </RequireAccess>
              }
            />
            <Route
              path="submit-event"
              element={
                <RequireAccess>
                  <SubmitEvent />
                </RequireAccess>
              }
            />

            {/* Vendors */}
            <Route
              path="vendor"
              element={
                <RequireAccess role="vendor">
                  <VendorHome />
                </RequireAccess>
              }
            />

            <Route
              path="vendor/activities/:activityId/batches"
              element={
                <RequireAccess role="vendor">
                  <VendorBatches />
                </RequireAccess>
              }
            />

            {/* Admin pages, each needs its own permission */}
            <Route
              path="admin/users"
              element={
                <RequireAccess permission="users.view">
                  <AdminUsersPage />
                </RequireAccess>
              }
            />
            <Route
              path="admin/vendors"
              element={
                <RequireAccess permission="vendors.approve">
                  <AdminVendorsPage />
                </RequireAccess>
              }
            />
            <Route
              path="admin/activities"
              element={
                <RequireAccess permission="activities.manage">
                  <AdminActivities />
                </RequireAccess>
              }
            />

            <Route
              path="admin/review"
              element={
                <RequireAccess permission="activities.manage">
                  <AdminReviewActivities />
                </RequireAccess>
              }
            />
            <Route
              path="admin/events"
              element={
                <RequireAccess permission="activities.manage">
                  <AdminEvents />
                </RequireAccess>
              }
            />
            <Route
              path="admin/catalogue"
              element={
                <RequireAccess permission="catalogue.manage">
                  <AdminCatalogue />
                </RequireAccess>
              }
            />
            <Route
              path="admin/settings"
              element={
                <RequireAccess permission="settings.edit">
                  <AdminSettings />
                </RequireAccess>
              }
            />

            <Route path="*" element={<p>Page not found.</p>} />
          </Route>
        </Routes>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
