import { Navigate, Outlet, useLocation, useNavigate } from "react-router";
import { MenuRail } from "@rnine/ninesync";
import { useAuth } from "../../../context/auth/useAuth";
import { canManageUsers, canSeeDashboard } from "../access";
import "./Dashboard.scss";

/**
 * /settings/dashboard: a MenuRail on the left (Users, Audit logs), each its
 * own sub-path. Moderator and up; Users only for Admin and Root.
 */
const Dashboard = () => {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  if (!user || !canSeeDashboard(user)) return <Navigate to="/settings" replace />;

  const items = [
    ...(canManageUsers(user) ? [{ key: "users", label: "Users" }] : []),
    { key: "audit-logs", label: "Audit logs" },
  ];
  const active = pathname.split("/")[3];
  if (!items.some((item) => item.key === active)) {
    return <Navigate to={`/settings/dashboard/${items[0].key}`} replace />;
  }

  return (
    <div className="ump-dashboard">
      <div className="ump-dashboard__nav">
        <MenuRail
          items={items}
          activeKey={active}
          onSelect={(key) => navigate(`/settings/dashboard/${key}`)}
          label="Dashboard"
        />
      </div>
      <div className="ump-dashboard__page">
        <Outlet />
      </div>
    </div>
  );
};

export default Dashboard;
