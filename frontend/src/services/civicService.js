import api from "./api";

export const authApi = {
  login: (payload) => api.post("/auth/login/", payload).then((r) => r.data),
  register: (payload) => api.post("/auth/register/", payload).then((r) => r.data),
  getProfile: () => api.get("/auth/profile/").then((r) => r.data),
  updateProfile: (payload) => {
    const headers = payload instanceof FormData ? { "Content-Type": "multipart/form-data" } : {};
    return api.patch("/auth/profile/", payload, { headers }).then((r) => r.data);
  },
  changePassword: (payload) => api.post("/auth/change-password/", payload).then((r) => r.data),
  forgotPassword: (payload) => api.post("/auth/forgot-password/", payload).then((r) => r.data),
  resetPassword: (payload) => api.post("/auth/reset-password/", payload).then((r) => r.data),
};

export const metaApi = {
  getDepartments: () => api.get("/departments/").then((r) => r.data),
  createDepartment: (payload) => api.post("/departments/", payload).then((r) => r.data),
  updateDepartment: (id, payload) => api.patch(`/departments/${id}/`, payload).then((r) => r.data),
  deleteDepartment: (id) => api.delete(`/departments/${id}/`).then((r) => r.data),

  getCategories: (params) => api.get("/categories/", { params }).then((r) => r.data),
  createCategory: (payload) => api.post("/categories/", payload).then((r) => r.data),
  updateCategory: (id, payload) => api.patch(`/categories/${id}/`, payload).then((r) => r.data),
  deleteCategory: (id) => api.delete(`/categories/${id}/`).then((r) => r.data),

  getAuthorities: (params) => api.get("/authorities/", { params }).then((r) => r.data),

  getSLAConfigs: () => api.get("/sla/").then((r) => r.data),
  updateSLAConfig: (id, payload) => api.patch(`/sla/${id}/`, payload).then((r) => r.data),
};

export const complaintsApi = {
  list: (params) => api.get("/complaints/", { params }).then((r) => r.data),
  get: (id) => api.get(`/complaints/${id}/`).then((r) => r.data),
  create: (formData) =>
    api
      .post("/complaints/", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      })
      .then((r) => r.data),
  analyze: (payload) => api.post("/complaints/analyze/", payload).then((r) => r.data),
  checkDuplicates: (payload) =>
    api.post("/complaints/check-duplicates/", payload).then((r) => r.data),
  nearby: (params) => api.get("/complaints/nearby/", { params }).then((r) => r.data),
  overdue: () => api.get("/complaints/overdue/").then((r) => r.data),
  runSlaCheck: () => api.post("/complaints/run-sla-check/").then((r) => r.data),

  updateStatus: (id, formData) =>
    api
      .patch(`/complaints/${id}/status/`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      })
      .then((r) => r.data),
  assign: (id, payload) => api.post(`/complaints/${id}/assign/`, payload).then((r) => r.data),
  verify: (id, formData) =>
    api
      .post(`/complaints/${id}/verify/`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      })
      .then((r) => r.data),
  confirmResolution: (id, payload) =>
    api.post(`/complaints/${id}/confirm-resolution/`, payload).then((r) => r.data),
  reopen: (id, payload) => api.post(`/complaints/${id}/reopen/`, payload).then((r) => r.data),
  respond: (id, payload) => api.post(`/complaints/${id}/respond/`, payload).then((r) => r.data),
  overridePriority: (id, payload) =>
    api.post(`/complaints/${id}/override-priority/`, payload).then((r) => r.data),
};

export const analyticsApi = {
  citizenDashboard: () => api.get("/dashboard/citizen/").then((r) => r.data),
  authorityDashboard: () => api.get("/dashboard/authority/").then((r) => r.data),
  adminDashboard: (params) => api.get("/dashboard/admin/", { params }).then((r) => r.data),
  categories: (params) => api.get("/analytics/categories/", { params }).then((r) => r.data),
  departments: (params) => api.get("/analytics/departments/", { params }).then((r) => r.data),
  trends: (params) => api.get("/analytics/trends/", { params }).then((r) => r.data),
  wards: (params) => api.get("/analytics/wards/", { params }).then((r) => r.data),
};

export const notificationsApi = {
  list: (params) => api.get("/notifications/", { params }).then((r) => r.data),
  markRead: (id) => api.patch(`/notifications/${id}/read/`).then((r) => r.data),
  markAllRead: () => api.post("/notifications/read-all/").then((r) => r.data),
};

export const adminUsersApi = {
  list: (params) => api.get("/admin/users/", { params }).then((r) => r.data),
  create: (payload) => api.post("/admin/users/", payload).then((r) => r.data),
  update: (id, payload) => api.patch(`/admin/users/${id}/`, payload).then((r) => r.data),
  delete: (id) => api.delete(`/admin/users/${id}/`).then((r) => r.data),
  auditLogs: (params) => api.get("/admin/audit-logs/", { params }).then((r) => r.data),
};

export const financeApi = {
  // Workers
  listWorkers: (params) => api.get("/finance/workers/", { params }).then((r) => r.data),
  listDepartmentWorkers: (departmentId, params) =>
    api.get(`/departments/${departmentId}/workers/`, { params }).then((r) => r.data),
  createDepartmentWorker: (departmentId, payload) =>
    api.post(`/departments/${departmentId}/workers/`, payload).then((r) => r.data),
  createWorker: (payload) => api.post("/finance/workers/", payload).then((r) => r.data),
  updateWorker: (id, payload) => api.patch(`/finance/workers/${id}/`, payload).then((r) => r.data),
  deleteWorker: (id) => api.delete(`/finance/workers/${id}/`).then((r) => r.data),
  toggleWorkerStatus: (id) => api.post(`/finance/workers/${id}/toggle-status/`).then((r) => r.data),
  bulkPreviewWorkers: (formData) =>
    api
      .post("/finance/workers/bulk-preview/", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      })
      .then((r) => r.data),
  bulkUploadWorkers: (formData) =>
    api
      .post("/finance/workers/bulk-upload/", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      })
      .then((r) => r.data),
  getMyWorkerProfile: () => api.get("/finance/workers/me/").then((r) => r.data),
  updateMyWorkerProfile: (payload) => api.patch("/finance/workers/me/", payload).then((r) => r.data),
  getMyWorkerDepartment: () => api.get("/finance/workers/me/department/").then((r) => r.data),
  listBankAccounts: () => api.get("/finance/workers/me/bank-accounts/").then((r) => r.data),
  addBankAccount: (payload) => api.post("/finance/workers/me/bank-accounts/", payload).then((r) => r.data),
  verifyBankAccount: (id) => api.post(`/finance/workers/me/bank-accounts/${id}/verify/`).then((r) => r.data),
  deleteBankAccount: (id) => api.delete(`/finance/workers/me/bank-accounts/${id}/`).then((r) => r.data),

  // Department Funds & Thresholds
  listDepartmentFunds: () => api.get("/finance/departments/").then((r) => r.data),
  updateDepartmentThreshold: (id, payload) =>
    api.patch(`/finance/departments/${id}/threshold/`, payload).then((r) => r.data),
  getDepartmentTransactions: (id, params) =>
    api.get(`/finance/departments/${id}/transactions/`, { params }).then((r) => r.data),

  // Donations
  listDonations: (params) => api.get("/finance/donations/", { params }).then((r) => r.data),
  initiateDonation: (payload) => api.post("/finance/donations/initiate/", payload).then((r) => r.data),
  verifyDonation: (payload) => api.post("/finance/donations/verify/", payload).then((r) => r.data),
  markDonationFailed: (payload) => api.post("/finance/donations/mark-failed/", payload).then((r) => r.data),
  sandboxCheckoutDonation: (payload) =>
    api.post("/finance/donations/sandbox-checkout/", payload).then((r) => r.data),
  getDonationReceipt: (id) => api.get(`/finance/donations/${id}/receipt/`).then((r) => r.data),

  // Distributions
  listDistributions: (params) => api.get("/finance/distributions/", { params }).then((r) => r.data),
  previewDepartmentDistribution: (departmentId) =>
    api.get("/finance/distributions/preview/", { params: { department_id: departmentId } }).then((r) => r.data),
  distributeDepartmentFunds: (payload) =>
    api.post("/finance/distributions/distribute-department/", payload).then((r) => r.data),
  evaluateDistributions: (payload) =>
    api.post("/finance/distributions/evaluate/", payload).then((r) => r.data),
  approveDistribution: (id) =>
    api.post(`/finance/distributions/${id}/approve/`).then((r) => r.data),

  // Wallets & Withdrawals
  getMyWallet: () => api.get("/finance/wallets/me/").then((r) => r.data),
  getMyWalletTransactions: (params) =>
    api.get("/finance/wallets/me/transactions/", { params }).then((r) => r.data),
  manualWalletCredit: (payload) =>
    api.post("/finance/wallets/manual-credit/", payload).then((r) => r.data),
  listAdminWalletTransactions: (params) =>
    api.get("/finance/wallets/transactions/", { params }).then((r) => r.data),
  listWithdrawals: (params) => api.get("/finance/withdrawals/", { params }).then((r) => r.data),
  createWithdrawal: (payload) => api.post("/finance/withdrawals/", payload).then((r) => r.data),
  approveWithdrawal: (id) => api.post(`/finance/withdrawals/${id}/approve/`).then((r) => r.data),
  confirmSandboxPayout: (id, payload) =>
    api.post(`/finance/withdrawals/${id}/confirm-sandbox-payout/`, payload).then((r) => r.data),
  rejectWithdrawal: (id, payload) =>
    api.post(`/finance/withdrawals/${id}/reject/`, payload).then((r) => r.data),

  // Dashboards
  adminDashboard: (params) => api.get("/finance/dashboard/admin/", { params }).then((r) => r.data),
  workerDashboard: () => api.get("/finance/dashboard/worker/").then((r) => r.data),
};

export const systemConfigApi = {
  getConfig: () => api.get("/admin/system-config/").then((r) => r.data),
  updateConfig: (payload) => api.patch("/admin/system-config/", payload).then((r) => r.data),
  testEmail: (payload) => api.post("/admin/system-config/test-email/", payload).then((r) => r.data),
  testRazorpay: () => api.post("/admin/system-config/test-razorpay/").then((r) => r.data),
};
