import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from '@/app/providers/AuthProvider'
import { TimerProvider } from '@/app/providers/TimerProvider'
import { ToastProvider } from '@/components/feedback'
import AppLayout from '@/components/layout/AppLayout'
import { ROLES } from '@/constants/roles'
import { ProtectedRoute, RoleRoute } from '@/routes/ProtectedRoute'
import LoginPage from '@/features/auth/LoginPage'
import TimesheetWorkspacePage from '@/features/timesheet/TimesheetWorkspacePage'
import SpacesPage from '@/features/spaces/SpacesPage'
import DashboardPage from '@/features/dashboard/DashboardPage'
import ProjectsPage from '@/features/projects/ProjectsPage'
import TasksPage from '@/features/tasks/TasksPage'
import TaskDetailPage from '@/features/tasks/TaskDetailPage'
import ApprovalsPage from '@/features/approvals/ApprovalsPage'
import TemplatesPage from '@/features/templates/TemplatesPage'
import ReportsPage from '@/features/reports/ReportsPage'
import TeamsPage from '@/features/teams/TeamsPage'
import MasterDataPage from '@/features/admin/MasterDataPage'
import WorkspacesPage from '@/features/admin/WorkspacesPage'
import UnitsPage from '@/features/admin/UnitsPage'
import UsersPage from '@/features/admin/UsersPage'
import RolesPage from '@/features/admin/RolesPage'
import SettingsPage from '@/features/admin/SettingsPage'
import ProfilePage from '@/features/profile/ProfilePage'

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <TimerProvider>
            <Routes>
              <Route path="/login" element={<LoginPage />} />

              <Route element={<ProtectedRoute />}>
                <Route element={<AppLayout />}>
                  <Route path="/" element={<Navigate to="/dashboard" replace />} />
                  <Route path="/timesheet" element={<TimesheetWorkspacePage />} />
                  <Route path="/worklogs" element={<TimesheetWorkspacePage />} />
                  <Route path="/spaces" element={<SpacesPage />} />
                  <Route path="/spaces/:unitId" element={<SpacesPage />} />
                  <Route path="/projects" element={<ProjectsPage />} />
                  <Route path="/projects/:projectId" element={<SpacesPage />} />
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route path="/tasks" element={<TasksPage />} />
                  <Route path="/tasks/:id" element={<TaskDetailPage />} />
                  <Route path="/templates" element={<TemplatesPage />} />
                  <Route path="/reports" element={<ReportsPage />} />
                  <Route path="/profile" element={<ProfilePage />} />

                  <Route element={<RoleRoute allowedRoles={[ROLES.ADMIN, ROLES.KEPALA_UNIT]} />}>
                    <Route path="/approvals" element={<ApprovalsPage />} />
                    <Route path="/users" element={<UsersPage />} />
                    <Route path="/teams" element={<TeamsPage />} />
                  </Route>

                  <Route element={<RoleRoute allowedRoles={[ROLES.ADMIN]} />}>
                    <Route path="/master" element={<MasterDataPage />} />
                    <Route path="/workspaces" element={<WorkspacesPage />} />
                    <Route path="/units" element={<UnitsPage />} />
                    <Route path="/roles" element={<RolesPage />} />
                    <Route path="/settings" element={<SettingsPage />} />
                  </Route>
                </Route>
              </Route>

              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </TimerProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}
