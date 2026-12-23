import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/common/ProtectedRoute';
import ErrorBoundary from './components/common/ErrorBoundary';
import MainLayout from './layouts/MainLayout';
import LoginPage from './pages/auth/LoginPage';
import DashboardPage from './pages/dashboard/DashboardPage';
import UniversityListPage from './pages/universities/UniversityListPage';
import UniversityFormPage from './pages/universities/UniversityFormPage';
import UniversityCalendarPage from './pages/universities/UniversityCalendarPage';
import SectionListPage from './pages/sections/SectionListPage';
import SectionFormPage from './pages/sections/SectionFormPage';
import CoachListPage from './pages/coaches/CoachListPage';
import CoachFormPage from './pages/coaches/CoachFormPage';
import ManagerListPage from './pages/managers/ManagerListPage';
import ManagerFormPage from './pages/managers/ManagerFormPage';
import ManagerProfilePage from './pages/managers/ManagerProfilePage';
import ManagerAssignmentsPage from './pages/managers/ManagerAssignmentsPage';
import StudentListPage from './pages/students/StudentListPage';
import StudentFormPage from './pages/students/StudentFormPage';
import StudentAttendanceDetailPage from './pages/students/StudentAttendanceDetailPage';
import DailyAttendancePage from './pages/attendance/DailyAttendancePage';
import ReportsPage from './pages/reports/ReportsPage';
import Student360DirectoryPage from './pages/student360/Student360DirectoryPage';
import Student360DashboardPage from './pages/student360/Student360DashboardPage';
import Student360ProfilePage from './pages/student360/Student360ProfilePage';
import AssessmentsPage from './pages/student360/AssessmentsPage';
import ShortlistsPage from './pages/student360/ShortlistsPage';
import StudentRankingsPage from './pages/student360/RankingPages';
import RankingSettingsPage from './pages/student360/RankingSettingsPage';
import RankingHistoryPage from './pages/student360/RankingHistoryPage';
import AuditLogsPage from './pages/audit/AuditLogsPage';

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ErrorBoundary>
          <Routes>
          {/* Public Auth Route */}
          <Route path="/login" element={<LoginPage />} />

          {/* Protected Application Routes wrapped in MainLayout */}
          <Route
            element={
              <ProtectedRoute>
                <MainLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/" element={<Navigate to="/dashboard" replace />} />

            {/* University Management (Super Admin only) */}
            <Route
              path="/universities"
              element={
                <ProtectedRoute requiredRole="super_admin">
                  <UniversityListPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/universities/create"
              element={
                <ProtectedRoute requiredRole="super_admin">
                  <UniversityFormPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/universities/:id/edit"
              element={
                <ProtectedRoute requiredRole="super_admin">
                  <UniversityFormPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/universities/calendar"
              element={
                <ProtectedRoute requiredRole="super_admin">
                  <UniversityCalendarPage />
                </ProtectedRoute>
              }
            />

            {/* Section Management (Super Admin & Coaches) */}
            <Route path="/sections" element={<SectionListPage />} />
            <Route
              path="/sections/create"
              element={
                <ProtectedRoute requiredRole="super_admin">
                  <SectionFormPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/sections/:id/edit"
              element={
                <ProtectedRoute requiredRole="super_admin">
                  <SectionFormPage />
                </ProtectedRoute>
              }
            />

            {/* Manager Management (Super Admin only) */}
            <Route
              path="/managers"
              element={
                <ProtectedRoute requiredRole="super_admin">
                  <ManagerListPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/managers/create"
              element={
                <ProtectedRoute requiredRole="super_admin">
                  <ManagerFormPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/managers/:id"
              element={
                <ProtectedRoute requiredRole="super_admin">
                  <ManagerProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/managers/:id/edit"
              element={
                <ProtectedRoute requiredRole="super_admin">
                  <ManagerFormPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/managers/:id/assignments"
              element={
                <ProtectedRoute requiredRole="super_admin">
                  <ManagerAssignmentsPage />
                </ProtectedRoute>
              }
            />

            {/* Success Coach Management (Super Admin & authorized Managers) */}
            <Route
              path="/coaches"
              element={
                <ProtectedRoute requiredRole={['super_admin', 'manager']}>
                  <CoachListPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/coaches/create"
              element={
                <ProtectedRoute requiredRole={['super_admin', 'manager']} requiredManagerPermission="manageCoaches">
                  <CoachFormPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/coaches/:id/edit"
              element={
                <ProtectedRoute requiredRole={['super_admin', 'manager']}>
                  <CoachFormPage />
                </ProtectedRoute>
              }
            />

            {/* Student Directory (Super Admin & Coaches) */}
            <Route path="/students" element={<StudentListPage />} />
            <Route path="/students/create" element={<StudentFormPage />} />
            <Route path="/students/:id/edit" element={<StudentFormPage />} />
            <Route path="/students/:id/attendance" element={<StudentAttendanceDetailPage />} />

            {/* Daily Attendance Management (Super Admin & Coaches) */}
            <Route path="/attendance" element={<DailyAttendancePage />} />

            {/* Attendance Excel Reports (Super Admin & Permitted Coaches) */}
            <Route
              path="/reports"
              element={
                <ProtectedRoute requiredPermission="exportReports">
                  <ReportsPage />
                </ProtectedRoute>
              }
            />

            {/* Student 360° Management System */}
            <Route
              path="/student360"
              element={
                <ProtectedRoute requiredPermission="viewStudent360">
                  <Student360DirectoryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student360/dashboard"
              element={
                <ProtectedRoute requiredPermission="viewStudent360">
                  <Student360DashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student360/students/:studentId"
              element={
                <ProtectedRoute requiredPermission="viewStudent360">
                  <Student360ProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student360/assessments"
              element={
                <ProtectedRoute requiredPermission="manageAssessments">
                  <AssessmentsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student360/shortlists"
              element={
                <ProtectedRoute requiredPermission="manageShortlists">
                  <ShortlistsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student360/rankings"
              element={
                <ProtectedRoute requiredPermission="viewStudent360">
                  <StudentRankingsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student360/rankings/history"
              element={
                <ProtectedRoute requiredPermission="viewStudent360">
                  <RankingHistoryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student360/rankings/settings"
              element={
                <ProtectedRoute requiredRole="super_admin">
                  <RankingSettingsPage />
                </ProtectedRoute>
              }
            />

            {/* System Audit Logs (Super Admin only) */}
            <Route
              path="/audit-logs"
              element={
                <ProtectedRoute requiredRole="super_admin">
                  <AuditLogsPage />
                </ProtectedRoute>
              }
            />
          </Route>

          {/* Catch-all redirect */}
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </ErrorBoundary>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
