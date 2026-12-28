import http from '@/lib/http'

export const authService = {
  async login(payload) {
    const res = await http.post('/auth/login', payload)
    return res.data.data
  },
  async refresh(refreshToken) {
    const res = await http.post('/auth/refresh', { refresh_token: refreshToken })
    return res.data.data
  },
  async logout(refreshToken) {
    if (!refreshToken) return
    await http.post('/auth/logout', { refresh_token: refreshToken })
  },
  async logoutAll() {
    await http.post('/auth/logout-all')
  },
  async getMe() {
    const res = await http.get('/auth/me')
    return res.data.data
  },
  async updateMe(payload) {
    const res = await http.patch('/auth/me', payload)
    return res.data.data
  },
  async changePassword(payload) {
    const res = await http.post('/auth/change-password', payload)
    return res.data
  },
}

export const dashboardService = {
  async getSummary(params = {}) {
    const res = await http.get('/dashboard/summary', { params })
    return res.data.data
  },
}

export const projectService = {
  async list(params = {}) {
    const res = await http.get('/projects', { params })
    return { items: res.data.data || [], meta: res.data.meta || null }
  },
  async getById(id) {
    const res = await http.get(`/projects/${id}`)
    return res.data.data
  },
  async nextCode(unitId) {
    const params = unitId ? { unit_id: unitId } : {}
    const res = await http.get('/projects/next-code', { params })
    const data = res.data.data
    if (typeof data === 'string') return { code: data }
    return {
      code: data?.code || data?.next_code || data?.nextCode || '',
    }
  },
  async create(payload) {
    const res = await http.post('/projects', payload)
    return res.data.data
  },
  async update(id, payload) {
    const res = await http.patch(`/projects/${id}`, payload)
    return res.data.data
  },
  async remove(id) {
    const res = await http.delete(`/projects/${id}`)
    return res.data
  },
  async listMembers(projectId) {
    const res = await http.get(`/projects/${projectId}/members`)
    return res.data.data || []
  },
  async addMember(projectId, payload) {
    const res = await http.post(`/projects/${projectId}/members`, payload)
    return res.data.data
  },
  async updateMember(projectId, userId, payload) {
    const res = await http.patch(`/projects/${projectId}/members/${userId}`, payload)
    return res.data.data
  },
  async removeMember(projectId, userId) {
    const res = await http.delete(`/projects/${projectId}/members/${userId}`)
    return res.data
  },
}

export const taskService = {
  async list(params = {}) {
    const res = await http.get('/tasks', { params })
    return { items: res.data.data || [], meta: res.data.meta || null }
  },
  async listRevisions(params = {}) {
    const res = await http.get('/tasks/revisions', { params })
    return { items: res.data.data || [], meta: res.data.meta || null }
  },
  async getById(id) {
    const res = await http.get(`/tasks/${id}`)
    return res.data.data
  },
  async create(payload) {
    const res = await http.post('/tasks', payload)
    return res.data.data
  },
  async createBulk(payload) {
    const res = await http.post('/tasks/bulk', payload)
    return res.data.data
  },
  async update(id, payload) {
    const res = await http.patch(`/tasks/${id}`, payload)
    return res.data.data
  },
  async changeStatus(id, payload) {
    const res = await http.patch(`/tasks/${id}/status`, payload)
    return res.data.data
  },
  async remove(id) {
    const res = await http.delete(`/tasks/${id}`)
    return res.data
  },
  async getProgressHistory(id) {
    const res = await http.get(`/tasks/${id}/progress-history`)
    return res.data.data || []
  },
  async addSubtask(taskId, payload) {
    const res = await http.post(`/tasks/${taskId}/subtasks`, payload)
    return res.data.data
  },
  async updateSubtask(taskId, subtaskId, payload) {
    const res = await http.patch(`/tasks/${taskId}/subtasks/${subtaskId}`, payload)
    return res.data.data
  },
  async deleteSubtask(taskId, subtaskId) {
    const res = await http.delete(`/tasks/${taskId}/subtasks/${subtaskId}`)
    return res.data
  },
  async getDailyChecklist(taskId, workDate) {
    const res = await http.get(`/tasks/${taskId}/daily-checklist`, {
      params: workDate ? { work_date: workDate } : undefined,
    })
    return res.data.data
  },
  async updateDailyChecklistItem(taskId, checkId, payload) {
    const res = await http.patch(`/tasks/${taskId}/daily-checklist/${checkId}`, payload)
    return res.data.data
  },
  async addComment(taskId, payload) {
    const res = await http.post(`/tasks/${taskId}/comments`, payload)
    return res.data.data
  },
  async uploadAttachment(taskId, file) {
    const form = new FormData()
    form.append('file', file)
    const res = await http.post(`/tasks/${taskId}/attachments`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return res.data.data
  },
  async fetchAttachmentBlobUrl(taskId, attachmentId, mimeType) {
    const res = await http.get(`/tasks/${taskId}/attachments/${attachmentId}/download`, {
      responseType: 'blob',
    })
    const blob = new Blob([res.data], {
      type: mimeType || res.headers['content-type'] || 'application/octet-stream',
    })
    return window.URL.createObjectURL(blob)
  },
  async downloadAttachment(taskId, attachmentId, filename) {
    const res = await http.get(`/tasks/${taskId}/attachments/${attachmentId}/download`, {
      responseType: 'blob',
    })
    const url = window.URL.createObjectURL(new Blob([res.data]))
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', filename || 'lampiran')
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(url)
  },
  async deleteAttachment(taskId, attachmentId) {
    const res = await http.delete(`/tasks/${taskId}/attachments/${attachmentId}`)
    return res.data
  },
}

export const worklogService = {
  async list(params = {}) {
    const res = await http.get('/worklogs', { params })
    return { items: res.data.data || [], meta: res.data.meta || null }
  },
  async getById(id) {
    const res = await http.get(`/worklogs/${id}`)
    return res.data.data
  },
  async create(payload) {
    const res = await http.post('/worklogs', payload)
    return { worklog: res.data.data, meta: res.data.meta || null }
  },
  async update(id, payload) {
    const res = await http.patch(`/worklogs/${id}`, payload)
    return { worklog: res.data.data, meta: res.data.meta || null }
  },
  async remove(id) {
    const res = await http.delete(`/worklogs/${id}`)
    return res.data
  },
  async review(id, payload) {
    const res = await http.patch(`/worklogs/${id}/review`, payload)
    return res.data.data
  },
}

export const templateService = {
  async list(params = {}) {
    const res = await http.get('/templates', { params })
    return { items: res.data.data || [], meta: res.data.meta || null }
  },
  async create(payload) {
    const res = await http.post('/templates', payload)
    return res.data.data
  },
  async update(id, payload) {
    const res = await http.patch(`/templates/${id}`, payload)
    return res.data.data
  },
  async remove(id) {
    const res = await http.delete(`/templates/${id}`)
    return res.data
  },
  async createTask(templateId, payload) {
    const res = await http.post(`/templates/${templateId}/create-task`, payload)
    return res.data.data
  },
  async createTasksBulk(templateId, payload) {
    const res = await http.post(`/templates/${templateId}/create-tasks`, payload)
    return res.data.data
  },
}

export const reportService = {
  async getTasksReport(params = {}) {
    const res = await http.get('/reports/tasks', { params })
    return res.data.data
  },
  async getWorklogsReport(params = {}) {
    const res = await http.get('/reports/worklogs', { params })
    return res.data.data
  },
  async getWorklogCompleteness(params = {}) {
    const res = await http.get('/reports/worklog-completeness', { params })
    return res.data.data
  },
  async exportCsv(params = {}) {
    const res = await http.get('/reports/export', {
      params: { ...params, format: 'csv' },
      responseType: 'blob',
    })
    const disposition = res.headers['content-disposition'] || ''
    const match = disposition.match(/filename="?([^"]+)"?/)
    const filename = match ? match[1] : `timesheet-report-${params.type || 'tasks'}.csv`
    const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv;charset=utf-8;' }))
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', filename)
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(url)
  },
}

export const unitService = {
  async list(params = {}) {
    const res = await http.get('/units', { params })
    return { items: res.data.data || [], meta: res.data.meta || null }
  },
  // Mengembalikan detail unit beserta members (anggota) dan projects milik unit.
  async getById(id) {
    const res = await http.get(`/units/${id}`)
    return res.data.data
  },
  async create(payload) {
    const res = await http.post('/units', payload)
    return res.data.data
  },
  async update(id, payload) {
    const res = await http.patch(`/units/${id}`, payload)
    return res.data.data
  },
  async assignHead(id, nikKaryawan) {
    const res = await http.patch(`/units/${id}/head`, { nik_karyawan: nikKaryawan })
    return res.data.data
  },
  async assignMembers(id, userIds) {
    const res = await http.post(`/units/${id}/members`, { user_ids: userIds })
    return res.data.data
  },
}

export const userService = {
  async list(params = {}) {
    const res = await http.get('/users', { params })
    return { items: res.data.data || [], meta: res.data.meta || null }
  },
  async getActivity(id, params = {}) {
    const res = await http.get(`/users/${id}/activity`, { params })
    return { items: res.data.data || [], meta: res.data.meta || null }
  },
  async create(payload) {
    const res = await http.post('/users', payload)
    return res.data.data
  },
  async update(id, payload) {
    const res = await http.patch(`/users/${id}`, payload)
    return res.data.data
  },
  async resetPassword(id, newPassword) {
    const res = await http.post(`/users/${id}/reset-password`, { new_password: newPassword })
    return res.data
  },
}

export const roleService = {
  async list(params = {}) {
    const res = await http.get('/roles', { params })
    return { items: res.data.data || [], meta: res.data.meta || null }
  },
  async getById(id) {
    const res = await http.get(`/roles/${id}`)
    return res.data.data
  },
  async create(payload) {
    const res = await http.post('/roles', payload)
    return res.data.data
  },
  async update(id, payload) {
    const res = await http.patch(`/roles/${id}`, payload)
    return res.data.data
  },
  async remove(id) {
    const res = await http.delete(`/roles/${id}`)
    return res.data
  },
}

export const workspaceService = {
  async list() {
    const res = await http.get('/workspaces')
    return res.data.data || []
  },
  // Backend hanya menyediakan POST & PATCH (tanpa DELETE) — hapus diganti nonaktif.
  async create(payload) {
    const res = await http.post('/workspaces', payload)
    return res.data.data
  },
  async update(id, payload) {
    const res = await http.patch(`/workspaces/${id}`, payload)
    return res.data.data
  },
}

export const settingService = {
  async getAll() {
    const res = await http.get('/settings')
    return res.data.data
  },
  async updateWorkHoursPolicy(payload) {
    const res = await http.patch('/settings/work-hours-policy', payload)
    return res.data.data
  },
  async updateRolePermissions(payload) {
    const res = await http.patch('/settings/role-permissions', payload)
    return res.data.data
  },
}

export const prioritasService = {
  async list() {
    const res = await http.get('/prioritas')
    return res.data.data || []
  },
}

export const notificationService = {
  async list(params = {}) {
    const res = await http.get('/notifications', { params })
    return { items: res.data.data || [], meta: res.data.meta || null }
  },
  async markRead(id) {
    const res = await http.patch(`/notifications/${id}/read`)
    return { item: res.data.data || null, meta: res.data.meta || null }
  },
  async markAllRead() {
    const res = await http.patch('/notifications/read-all')
    return { data: res.data.data || null, meta: res.data.meta || null }
  },
}
