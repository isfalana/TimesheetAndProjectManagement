import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from '@/app/providers/AuthProvider'
import { ToastProvider } from '@/components/feedback'
import AppLayout from '@/components/layout/AppLayout'
import { ROLES } from '@/constants/roles'
import { ProtectedRoute, RoleRoute } from '@/routes/ProtectedRoute'
import LoginPage from '@/features/auth/LoginPage'
import DashboardPage from '@/features/dashboard/DashboardPage'
import ProjectsPage from '@/features/projects/ProjectsPage'
import TasksPage from '@/features/tasks/TasksPage'
import TaskDetailPage from '@/features/tasks/TaskDetailPage'
import WorklogsPage from '@/features/worklogs/WorklogsPage'
import ApprovalsPage from '@/features/approvals/ApprovalsPage'
import TemplatesPage from '@/features/templates/TemplatesPage'
import ReportsPage from '@/features/reports/ReportsPage'
import UnitsPage from '@/features/admin/UnitsPage'
import UsersPage from '@/features/admin/UsersPage'
import SettingsPage from '@/features/admin/SettingsPage'
import ProfilePage from '@/features/profile/ProfilePage'

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />

            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>
                <Route path="/" element={<Navigate to="/dashboard" replace />} />
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/projects" element={<ProjectsPage />} />
                <Route path="/tasks" element={<TasksPage />} />
                <Route path="/tasks/:id" element={<TaskDetailPage />} />
                <Route path="/worklogs" element={<WorklogsPage />} />
                <Route path="/templates" element={<TemplatesPage />} />
                <Route path="/reports" element={<ReportsPage />} />
                <Route path="/profile" element={<ProfilePage />} />

                <Route element={<RoleRoute allowedRoles={[ROLES.ADMIN, ROLES.KEPALA_UNIT]} />}>
                  <Route path="/approvals" element={<ApprovalsPage />} />
                  <Route path="/users" element={<UsersPage />} />
                </Route>

                <Route element={<RoleRoute allowedRoles={[ROLES.ADMIN]} />}>
                  <Route path="/units" element={<UnitsPage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                </Route>
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}
