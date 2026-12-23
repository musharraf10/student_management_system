import { useAuth } from '../../context/AuthContext';
import SuperAdminDashboard from '../../components/dashboard/SuperAdminDashboard';
import ManagerDashboard from '../../components/dashboard/ManagerDashboard';
import CoachDashboard from '../../components/dashboard/CoachDashboard';

export default function DashboardPage() {
  const { isSuperAdmin, isManager } = useAuth();

  if (isSuperAdmin) return <SuperAdminDashboard />;
  if (isManager) return <ManagerDashboard />;
  return <CoachDashboard />;
}
