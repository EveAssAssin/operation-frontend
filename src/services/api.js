// services/api.js
// Axios 實例設定：統一管理 API 請求 / 錯誤處理 / Token
// ⚠️ Response interceptor 已自動解包 response.data
//    所以 api.get() / api.post() 的回傳值已經是後端 JSON body
//    正確用法：res.success / res.data / res.message
//    錯誤用法：res.data.success（多解了一層）

import axios from 'axios';

const isLocalhost =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1');

const baseURL = isLocalhost
  ? '/api'
  : (import.meta.env.VITE_API_URL || 'https://operation-backend.onrender.com/api');

const api = axios.create({
  baseURL,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

// Request 攔截器：自動帶入 Token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('operation_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;

  if (config.data instanceof FormData) {
    delete config.headers['Content-Type'];
  }
  return config;
});

// Response 攔截器：統一解包 + 錯誤處理
api.interceptors.response.use(
  (response) => response.data,   // ← 已自動解包一層
  (error) => {
    if (error.response?.status === 401) {
      const reqUrl = error.config?.url || '';
      // 凡是 LIFF / webhook / 廠商後台這類「不需 SSO 登入」的端點，
      // 即便回 401 也不該把人踢去 /login（否則 LIFF 頁會被營運部 SSO 蓋掉）
      const isPublicApi =
        reqUrl.includes('/public/') ||
        reqUrl.includes('/appointed-units/bind/') ||
        reqUrl.includes('/appointed-units/config') ||
        reqUrl.includes('/appointed-units/line/') ||
        reqUrl.includes('/vendor/') ||
        reqUrl.includes('/sign/') ||
        reqUrl.includes('/regulations-review');   // 推播連結審核（票券，2026-11-09）：過期顯示提示，不踢去登入
      // 同樣，目前在 LIFF 頁時不要強制跳 /login
      const onLiffPage = typeof window !== 'undefined' && window.location.pathname.startsWith('/liff/');
      if (!isPublicApi && !onLiffPage) {
        localStorage.removeItem('operation_token');
        localStorage.removeItem('operation_user');
        window.location.href = '/login';
      }
    }
    if (!error.response && error.code === 'ECONNABORTED') return Promise.reject({ message: `等了 ${Math.round((error.config?.timeout || 0) / 1000)} 秒還沒有回應：伺服器可能還在處理（例如 AI 還在寫），先不要重複按，稍等一下重新整理看看`, code: 'TIMEOUT' });   // 2026-11-11：以前一律「網路連線異常」，分不出是逾時
    return Promise.reject(error.response?.data || { message: '網路連線異常' });
  }
);

// Auth API
export const authApi = {
  login: (app_number) => api.post('/auth/login', { app_number }),
  me:    () => api.get('/auth/me'),
  sso:   (app_number) => api.get('/auth/sso', { params: { app_number } }),
};

// Personnel API
export const personnelApi = {
  getDepartments: () => api.get('/personnel/departments'),
  getEmployees: (params = {}) => api.get('/personnel/employees', { params }),
  getEmployee: (id) => api.get(`/personnel/employees/${id}`),
  updateLineUid: (id, lineUid) =>
    api.patch(`/personnel/employees/${id}/line-uid`, { line_uid: lineUid }),
  triggerSync: () => api.post('/personnel/sync'),
  getSyncStatus: () => api.get('/personnel/sync/status'),
  getSyncDetail: (logId) => api.get(`/personnel/sync/status/${logId}`),
  triggerLineUidSync: () => api.post('/personnel/sync-line-uid'),
  getLineUidSyncStatus: () => api.get('/personnel/sync-line-uid/status'),
};

// Billing API（開帳系統，operation_lead 以上）
export const billingApi = {
  getSummary:  (month) =>
    api.get('/billing/summary', { params: { month } }),
  getOrders:   (month, store_erpid) =>
    api.get('/billing/orders', { params: { month, store_erpid } }),
  sync:        (month) =>
    api.post('/billing/sync', month ? { month } : {}),
  getSyncLogs: (limit = 10) =>
    api.get('/billing/sync/logs', { params: { limit } }),
  // Method B：從市場 API 取得含照片/完工備註的完整訂單明細
  getOrderDetail: (sourceType, sourceId) =>
    api.get(`/billing/order-detail/${sourceType}/${sourceId}`),
  // 路奇天格鏡片帳單（chi-finance-system）— 同步等待回應版本（最多 60 秒）
  syncChiFinanceLens: (period) =>
    api.post('/billing/sync/chi-finance-lens/sync-now', { period }, { timeout: 60000 }),
  // 企劃部廣告費同步 — 同步等待回應版本 (debug 含 DB 寫入後實際筆數 + samples)
  syncAdBudgetDebug: (month) =>
    api.post('/billing/ad-sync-debug', {}, { params: { month }, timeout: 60000 }),
  // 暴力版同步：所有 error 都回 200 + body，不會被任何中間件吞掉
  syncAdBudgetV2: (month) =>
    api.post('/billing/ad-sync-v2', {}, { params: { month }, timeout: 60000 }),
  // 企劃部廣告費明細（同月份）
  getAdOrders: (month) =>
    api.get('/billing/ad-orders', { params: { month } }),
  // 環境變數檢查（給 ad budget 用，看 AD_BUDGET_API_URL 是否設定）
  envCheck: () => api.get('/billing/env-check'),
  // 純測試廣告費 API（不寫 DB）— 看廣告費後端是否能正常回應
  adApiDebug: (month) =>
    api.get('/billing/ad-debug', { params: { month }, timeout: 30000 }),
};

// Billing V2 API（開帳系統 v2）
export const billingV2Api = {
  // 來源單位
  getSources:       (params = {}) => api.get('/billing-v2/sources', { params }),
  getSource:        (id) => api.get(`/billing-v2/sources/${id}`),
  createSource:     (data) => api.post('/billing-v2/sources', data),
  updateSource:     (id, data) => api.patch(`/billing-v2/sources/${id}`, data),
  // 會計科目
  getCategories:    (sourceId, all = false) =>
    api.get(`/billing-v2/sources/${sourceId}/categories`, { params: { all } }),
  createCategory:   (sourceId, data) =>
    api.post(`/billing-v2/sources/${sourceId}/categories`, data),
  updateCategory:   (id, data) => api.patch(`/billing-v2/categories/${id}`, data),
  // 帳單
  getBills:         (params = {}) => api.get('/billing-v2/bills', { params }),
  getBill:          (id) => api.get(`/billing-v2/bills/${id}`),
  createBill:       (data) => api.post('/billing-v2/bills', data),
  updateBill:       (id, data) => api.patch(`/billing-v2/bills/${id}`, data),
  updateAllocations:(id, allocations) =>
    api.put(`/billing-v2/bills/${id}/allocations`, { allocations }),
  submitBill:       (id) => api.post(`/billing-v2/bills/${id}/submit`),
  confirmBill:      (id) => api.post(`/billing-v2/bills/${id}/confirm`),
  distributeBill:   (id) => api.post(`/billing-v2/bills/${id}/distribute`),
  voidBill:         (id, reason) =>
    api.post(`/billing-v2/bills/${id}/void`, { void_reason: reason }),
  // 月報
  getReport:        (period) => api.get(`/billing-v2/report/${period}`),
  // 廠商帳號管理（後台用）
  getVendorAccounts: (params = {}) => api.get('/billing-v2/vendors', { params }),
  createVendorAccount: (data) => api.post('/billing-v2/vendors', data),
  updateVendorAccount: (id, data) => api.patch(`/billing-v2/vendors/${id}`, data),
};

// 路奇廠商代號 ↔ 中文名對照（chi-finance）
export const chiVendorsApi = {
  list:   (params = {}) => api.get('/chi-vendors', { params }),
  create: (data)        => api.post('/chi-vendors', data),
  update: (code, data)  => api.patch(`/chi-vendors/${code}`, data),
};

// Vendor API（廠商後台，獨立 JWT）
const vendorApi_base = axios.create({
  baseURL: (() => {
    const isLocalhost = typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
    return isLocalhost ? '/api/vendor'
      : (import.meta.env.VITE_API_URL
          ? import.meta.env.VITE_API_URL.replace('/api', '/api/vendor')
          : 'https://operation-backend.onrender.com/api/vendor');
  })(),
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});
vendorApi_base.interceptors.request.use((config) => {
  const token = localStorage.getItem('vendor_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
vendorApi_base.interceptors.response.use(
  (r) => r.data,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('vendor_token');
      window.location.href = '/vendor/login';
    }
    return Promise.reject(error.response?.data || { message: '網路連線異常' });
  }
);
export const vendorApi = {
  login:        (username, password) => vendorApi_base.post('/login', { username, password }),
  me:           () => vendorApi_base.get('/me'),
  getCategories:() => vendorApi_base.get('/categories'),
  getBills:     (params = {}) => vendorApi_base.get('/bills', { params }),
  getBill:      (id) => vendorApi_base.get(`/bills/${id}`),
  createBill:   (data) => vendorApi_base.post('/bills', data),
  updateBill:   (id, data) => vendorApi_base.patch(`/bills/${id}`, data),
  submitBill:   (id) => vendorApi_base.post(`/bills/${id}/submit`),

  // ── 廠商前台 — 基本資料 / 銀行帳號 / 請款（S1）─────────────
  // 基本資料
  getProfile:        ()         => vendorApi_base.get('/profile'),
  updateProfile:     (body)     => vendorApi_base.patch('/profile', body),
  // 銀行帳號
  listBankAccounts:  ()         => vendorApi_base.get('/bank-accounts'),
  createBankAccount: (body)     => vendorApi_base.post('/bank-accounts', body),
  updateBankAccount: (id, body) => vendorApi_base.patch(`/bank-accounts/${id}`, body),
  deleteBankAccount: (id)       => vendorApi_base.delete(`/bank-accounts/${id}`),
  // 請款單
  listRequests:      (params = {})    => vendorApi_base.get('/requests', { params }),
  getRequest:        (id)             => vendorApi_base.get(`/requests/${id}`),
  createRequest:     (body)           => vendorApi_base.post('/requests', body),
  updateRequest:     (id, body)       => vendorApi_base.patch(`/requests/${id}`, body),
  deleteRequest:     (id)             => vendorApi_base.delete(`/requests/${id}`),
  submitRequest:     (id)             => vendorApi_base.post(`/requests/${id}/submit`),
  // 附件
  addFile:           (id, body)       => vendorApi_base.post(`/requests/${id}/files`, body),
  uploadFile:        (id, file, file_type) => { const fd = new FormData(); fd.append('file', file); return vendorApi_base.post(`/requests/${id}/upload?file_type=${file_type}`, fd, { headers: { 'Content-Type': 'multipart/form-data' } }); },
  deleteFile:        (id)             => vendorApi_base.delete(`/files/${id}`),
  // 分配門市（2026-10-20）／我的合約
  targets:           ()               => vendorApi_base.get('/targets'),
  saveAllocations:   (id, rows)       => vendorApi_base.put(`/requests/${id}/allocations`, { rows }),
  contracts:         ()               => vendorApi_base.get('/contracts'),
  subjects:          ()               => vendorApi_base.get('/subjects'),
  changePassword:    (body)           => vendorApi_base.post('/change-password', body),
};

// Checks API（支票紀錄系統 v2）
export const checksApi = {
  // 科目
  getSubjects:     ()              => api.get('/checks/subjects'),
  getSubjectsTree: ()              => api.get('/checks/subjects/tree'),
  createSubject:   (name, parentId) => api.post('/checks/subjects', { name, parent_id: parentId || null }),
  updateSubject:   (id, data)      => api.patch(`/checks/subjects/${id}`, data),
  // 批次
  getBatches:      (params = {})   => api.get('/checks/batches', { params }),
  getBatch:        (id)            => api.get(`/checks/batches/${id}`),
  createBatch:     (data)          => api.post('/checks/batches', data),
  updateBatch:     (id, data)      => api.patch(`/checks/batches/${id}`, data),
  // 個別支票
  updateCheck:     (id, data)      => api.patch(`/checks/checks/${id}`, data),
  payCheck:        (id)            => api.post(`/checks/checks/${id}/pay`),
  voidCheck:       (id, reason)    => api.post(`/checks/checks/${id}/void`, { void_reason: reason }),
  bounceCheck:     (id)            => api.post(`/checks/checks/${id}/bounce`),
  // 出款清單
  getToday:        ()              => api.get('/checks/today'),
  getUpcoming:     (days = 7)      => api.get('/checks/upcoming', { params: { days } }),
  getMonth:        (month)         => api.get('/checks/month', { params: { month } }),
  // 元大批次匯款 Excel
  exportEltonBatch: (yearMonth, checkIds = []) =>
    api.post(
      `/checks/export-elton/${yearMonth}`,
      { checkIds },
      { responseType: 'blob' }
    ),
  exportUnpaid: () =>
    api.post('/checks/export-unpaid', {}, { responseType: 'blob' }),
  // 台灣假日
  refreshHolidays: (year)          => api.post('/checks/holidays/refresh', {}, { params: { year } }),
  // 通知名單
  getTargets:      ()              => api.get('/checks/notify-targets'),
  createTarget:    (data)          => api.post('/checks/notify-targets', data),
  updateTarget:    (id, data)      => api.patch(`/checks/notify-targets/${id}`, data),
  deleteTarget:    (id)            => api.delete(`/checks/notify-targets/${id}`),
  testNotify:      ()              => api.post('/checks/notify-targets/test'),
  // Excel 匯入（timeout 拉長到 120s，大量寫入需要時間）
  importParse:     (formData)      => api.post('/checks/import/parse', formData, { timeout: 60000 }),
  importConfirm:   (data)          => api.post('/checks/import/confirm', data,    { timeout: 120000 }),
  // 刪除 / 清除 / 補付款
  deleteBatch:     (id)            => api.delete(`/checks/batches/${id}`),
  clearAll:        ()              => api.post('/checks/clear-all'),
  bulkPayPast:     ()              => api.post('/checks/bulk-pay-past'),
  // 科目合併
  mergeSubjects:   (keepId, mergeIds) => api.post('/checks/subjects/merge', { keep_id: keepId, merge_ids: mergeIds }),
  // 續票提醒
  getRenewalReminders: ()   => api.get('/checks/renewal-reminders'),
  resolveRenewal:      (id) => api.patch(`/checks/batches/${id}`, { renewal_needed: false }),
};

// Dashboard API（各模組獨立端點，平行載入互不阻塞）
export const dashboardApi = {
  getSalesHighlight:        (month) => api.get('/dashboard/highlights/sales',       month ? { params: { month } } : {}),
  getTrainingHighlight:     (date)  => api.get('/dashboard/highlights/training',    date  ? { params: { date  } } : {}),
  getEngineeringHighlight:  (date)  => api.get('/dashboard/highlights/engineering', date  ? { params: { date  } } : {}),
  getAuditHighlight:        (date)  => api.get('/dashboard/highlights/audit',       date  ? { params: { date  } } : {}),
  getEvaluationHighlight:   ()      => api.get('/dashboard/highlights/evaluation'),
  getRecruitmentHighlight:  ()      => api.get('/dashboard/highlights/recruitment'),
};

// Recruitment API（人力招募模組）
export const recruitmentApi = {
  getNeeds:          (status)       => api.get('/recruitment/needs', status ? { params: { status } } : {}),
  createNeed:        (body)         => api.post('/recruitment/needs', body),
  updateNeed:        (id, body)     => api.patch(`/recruitment/needs/${id}`, body),

  getApplicants:     (params = {})  => api.get('/recruitment/applicants', { params }),
  getAllApplicants:  (params = {})  => api.get('/recruitment/applicants', { params: { ...params, all: 'true' } }),
  createApplicant:   (body)         => api.post('/recruitment/applicants', body),
  updateApplicant:   (id, body)     => api.patch(`/recruitment/applicants/${id}`, body),
  editApplicant:     (id, body)     => api.put(`/recruitment/applicants/${id}`, body),
  checkRejectionHistory: (name, phone) =>
    api.get('/recruitment/applicants/check-rejection-history', { params: { name, phone } }),
  getPendingFollowUps: (days = 3) =>
    api.get('/recruitment/applicants/pending-follow-ups', { params: { days } }),
  deleteApplicant:   (id)           => api.delete(`/recruitment/applicants/${id}`),

  getInterviews:     (result)       => api.get('/recruitment/interviews', result ? { params: { result } } : {}),
  // 帶任意參數版（支援 month、result 等）
  getInterviewsByParams: (params = {}) => api.get('/recruitment/interviews', { params }),
  updateInterview:   (id, body)     => api.patch(`/recruitment/interviews/${id}`, body),
  uploadAudio:       (id, file)     => {
    const form = new FormData();
    form.append('audio', file);
    return api.post(`/recruitment/interviews/${id}/audio`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  uploadVideo:       (id, file)     => {
    const form = new FormData();
    form.append('video', file);
    return api.post(`/recruitment/interviews/${id}/video`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 600000, // 10 分鐘（大檔上傳）
    });
  },
  sendSms:           (id, phone, onboarding_url) => api.post(`/recruitment/interviews/${id}/sms`, { phone, onboarding_url }),
};

// Sales Events API（業績系統活動模組）
export const salesEventsApi = {
  getCalendar:       (month)     => api.get('/sales-events/calendar', month ? { params: { month } } : {}),
  getExternalEvents: ()          => api.get('/sales-events/external-events'),
  getExternalEvent:  (id)        => api.get(`/sales-events/external-events/${id}`),
  createExternalEvent: (body)    => api.post('/sales-events/external-events', body),
  updateExternalEvent: (id, body)=> api.put(`/sales-events/external-events/${id}`, body),
  deleteExternalEvent: (id)      => api.delete(`/sales-events/external-events/${id}`),
  updatePromotionPush: (templateId, body) => api.patch(`/sales-events/promotion-push/${templateId}`, body),
  updateAdPush:        (campaignId, body) => api.patch(`/sales-events/ad-push/${campaignId}`, body),
};

// Push Groups API（推播群組管理）
export const pushGroupsApi = {
  // 員工清單（有 app_number 且在職，用於選擇成員）
  getEmployees: ()           => api.get('/push-groups/employees'),
  // 群組 CRUD
  getGroups:    ()           => api.get('/push-groups'),
  getGroup:     (id)         => api.get(`/push-groups/${id}`),
  createGroup:  (body)       => api.post('/push-groups', body),
  updateGroup:  (id, body)   => api.put(`/push-groups/${id}`, body),
  deleteGroup:  (id)         => api.delete(`/push-groups/${id}`),
  // 發送推播
  sendPush:     (body)       => api.post('/push-groups/send', body),
};

// Recurring Expenses API（常態費用模組）
export const operationalExpensesApi = {
  list:   (params = {})            => api.get('/operational-expenses', { params }),
  get:    (id)                     => api.get(`/operational-expenses/${id}`),
  create: (body)                   => api.post('/operational-expenses', body),
  update: (id, body)               => api.patch(`/operational-expenses/${id}`, body),
  remove: (id)                     => api.delete(`/operational-expenses/${id}`),
  replaceAllocations: (id, allocations) => api.put(`/operational-expenses/${id}/allocations`, { allocations }),
  listFactsByCategory: (categoryId) => api.get(`/operational-expenses/facts/${categoryId}`),
  lookupFact: (q) => api.get('/operational-expenses/lookup-fact', { params: { q } }),
  detectAnomalies: (month)         => api.get('/operational-expenses/anomalies', { params: month ? { month } : {} }),
  getFactHistory:  (factId, months = 12) => api.get(`/operational-expenses/facts/${factId}/history`, { params: { months } }),
  getFactAllocatedMonths: (factId, excludeExpenseId = null) =>
    api.get(`/operational-expenses/facts/${factId}/allocated-months`, {
      params: excludeExpenseId ? { exclude_expense_id: excludeExpenseId } : {},
    }),
  getReport:       (params = {})   => api.get('/operational-expenses/report', { params }),
  exportReport:    (params = {})   => api.get('/operational-expenses/report/export', { params, responseType: 'blob' }),
  // 掃碼入帳
  scanResolve:     (items)         => api.post('/operational-expenses/scan/resolve', { items }),
  scanCommit:      (items)         => api.post('/operational-expenses/scan/commit', { items }),
  scanBindings:    ()              => api.get('/operational-expenses/scan/bindings'),
  deleteScanBinding: (id)          => api.delete(`/operational-expenses/scan/bindings/${id}`),
};

export const recurringExpensesApi = {
  // 主檔
  list:    (active)    => api.get('/recurring-expenses', active != null ? { params: { active } } : {}),
  get:     (id)        => api.get(`/recurring-expenses/${id}`),
  create:  (body)      => api.post('/recurring-expenses', body),
  update:  (id, body)  => api.patch(`/recurring-expenses/${id}`, body),
  remove:  (id)        => api.delete(`/recurring-expenses/${id}`),
  // 應付紀錄
  listPayments:   (month) => api.get('/recurring-expenses/payments', month ? { params: { month } } : {}),
  getTodayDue:    ()      => api.get('/recurring-expenses/payments/today'),
  markPaid:       (id, paid_note) => api.post(`/recurring-expenses/payments/${id}/pay`,   { paid_note }),
  unmarkPaid:     (id)            => api.post(`/recurring-expenses/payments/${id}/unpay`),
  updateCheck:    (id, body)      => api.patch(`/recurring-expenses/payments/${id}/check`, body),
  openChecks:     ()              => api.get('/recurring-expenses/checks/open'),
  recomputeDueDates: () => api.post('/recurring-expenses/recompute-due-dates'),
  // 元大批次匯款 Excel
  exportEltonBatch: (yearMonth, paymentIds = []) =>
    api.post(
      `/recurring-expenses/export-elton/${yearMonth}`,
      { payment_ids: paymentIds },
      { responseType: 'blob' }
    ),
  // 開帳對象選項
  getStores:      () => api.get('/recurring-expenses/options/stores'),
  getDepartments: () => api.get('/recurring-expenses/options/departments'),
};

// 文件庫
export const docLibraryApi = {
  // type: 'vendor' / 'rent' / 'employee'
  listCategories: (type)                       => api.get(`/doc-library/${type}/categories`),
  listDocs:       (type, category)             => api.get(`/doc-library/${type}/docs`, { params: { category } }),
  upload:         (type, file, params)         => {
    const fd = new FormData();
    fd.append('file', file);
    return api.post(`/doc-library/${type}/upload`, fd, {
      params,
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    });
  },
  update:         (id, body)                   => api.patch(`/doc-library/${id}`, body),
  remove:         (id)                         => api.delete(`/doc-library/${id}`),
};

// 通用附件
export const filesApi = {
  // entity_type 例：'contract' / 'medical_doc'
  list:    (entity_type, entity_id) =>
    api.get('/files', { params: { entity_type, entity_id } }),
  upload:  (entity_type, entity_id, file, { category, note } = {}) => {
    const fd = new FormData();
    fd.append('file', file);
    return api.post(`/files/upload`, fd, {
      params:  { entity_type, entity_id, category, note },
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  remove:  (id) => api.delete(`/files/${id}`),
};

// 合約管理模組
export const contractsApi = {
  list:        (type, status)   => api.get('/contracts', { params: { type, status } }),
  get:         (id)             => api.get(`/contracts/${id}`),
  create:      (body)           => api.post('/contracts', body),
  update:      (id, body)       => api.patch(`/contracts/${id}`, body),
  remove:      (id)             => api.delete(`/contracts/${id}`),
  listExpiring:(days = 60)      => api.get('/contracts/expiring', { params: { days } }),
  // 合約連動應付（2026-10-20 C3）
  linkExpense:  (id, expense_id, share) => api.post(`/contracts/${id}/link-expense`, { expense_id, share }),
  unlinkExpense:(expense_id)           => api.post('/contracts/unlink-expense', { expense_id }),
  addPayee:     (id, body)             => api.post(`/contracts/${id}/payees`, body),
  // 歷史
  listHistory:     (id, limit = 200) => api.get(`/contracts/${id}/history`, { params: { limit } }),
  // 提醒
  listReminders:   (id)              => api.get(`/contracts/${id}/reminders`),
  upsertReminders: (id, reminders)   => api.put(`/contracts/${id}/reminders`, { reminders }),
  // PDF 自動讀取（multipart）
  parsePdf:        (file, type)      => {
    const fd = new FormData();
    fd.append('file', file);
    return api.post(`/contracts/parse-pdf?type=${encodeURIComponent(type)}`, fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,   // 2 分鐘超時，Render 冷啟動 + Gemini 處理大 PDF 需要時間
    });
  },
};

// 系統更新模組（展示開發績效）
export const systemUpdatesApi = {
  listMembers:    ()                       => api.get('/system-updates/members'),
  listMonths:     ()                       => api.get('/system-updates/months'),
  getDaily:       (memberId, params)       => api.get(`/system-updates/members/${memberId}/daily`,   { params }),
  getMonthly:     (memberId, yearMonth)    => api.get(`/system-updates/members/${memberId}/monthly`, { params: { ym: yearMonth } }),
  aiSummarize:    (memberId, params)       => api.get(`/system-updates/members/${memberId}/ai-summarize`, { params, timeout: 120000 }),  // 2 分鐘超時
};

// Quests API（任務派發 → 市場部）
// 對應 market-backend internal API:
//   POST /api/internal/quest/create   建立任務
//   GET  /api/internal/quest/groups   列出 employee_groups（給 dropdown）
//   GET  /api/internal/quest/list     列出市場部任務（debug 用，目前 UI 沒接）
// x-internal-key 驗證在後端 routes/quests.js 統一處理。
export const questsApi = {
  // ── 派發 ─────────────────────────────────────────────
  list:        (params = {})           => api.get('/quests', { params }),
  get:         (id)                    => api.get(`/quests/${id}`),
  create:      (body)                  => api.post('/quests', body),
  resend:      (id)                    => api.post(`/quests/${id}/resend`),
  // 取得市場部 employee_groups 給 dropdown
  // 可選 include_members=1 讓後端把成員清單一起帶回
  getGroups:   (includeMembers = false) =>
    api.get('/quests/groups', includeMembers ? { params: { include_members: 1 } } : {}),

  // ── 審核（reviewer 由後端從登入者自動帶）─────────────
  listPending:    ()                 => api.get('/quests/submissions/pending'),
  listReviewed:   (limit = 50)       => api.get('/quests/submissions/reviewed', { params: { limit } }),
  approve:        (submissionId)     => api.post(`/quests/submissions/${submissionId}/approve`),
  reject:         (submissionId, reason) => api.post(`/quests/submissions/${submissionId}/reject`, { reason }),
  rejectResubmit: (submissionId, reason) => api.post(`/quests/submissions/${submissionId}/reject-resubmit`, { reason }),
};

// Processes API（各類流程）
// admin（需登入）+ public（QR 掃描後）
export const processesApi = {
  // 模板
  listTemplates:   (store_erpid)      => api.get('/processes/templates', store_erpid ? { params: { store_erpid } } : {}),
  getTemplate:     (id)               => api.get(`/processes/templates/${id}`),
  createTemplate:  (body)             => api.post('/processes/templates', body),
  updateTemplate:  (id, body)         => api.patch(`/processes/templates/${id}`, body),
  deleteTemplate:  (id)               => api.delete(`/processes/templates/${id}`),
  // 交接
  listHandovers:   (params = {})      => api.get('/processes/handovers', { params }),
  getHandover:     (id)               => api.get(`/processes/handovers/${id}`),
  createHandover:  (body)             => api.post('/processes/handovers', body),
  cancelHandover:  (id, reason)       => api.post(`/processes/handovers/${id}/cancel`, { reason }),
  // 選項
  listStores:      ()                 => api.get('/processes/options/stores'),
};

// Processes Public API（公開填寫頁用，不會自動帶 token）
// 特意走 fetch 而非 axios 實例：避免 401 自動踢出 + 不帶登入 token
const publicBase = (typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'))
  ? '/api/processes/public'
  : (import.meta.env.VITE_API_URL || 'https://operation-backend.onrender.com/api') + '/processes/public';

async function publicReq(method, path, body, isMultipart) {
  const opts = { method, headers: {} };
  if (body && !isMultipart) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  } else if (isMultipart) {
    opts.body = body;
  }
  const res = await fetch(`${publicBase}${path}`, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
  return data;
}

export const handoverPublicApi = {
  get:           (id)                       => publicReq('GET',  `/handovers/${id}`),
  identify:      (id, body)                 => publicReq('POST', `/handovers/${id}/identify`, body),
  submitOriginal:(id, body)                 => publicReq('POST', `/handovers/${id}/submit-original`, body),
  submitNew:     (id, body)                 => publicReq('POST', `/handovers/${id}/submit-new`, body),
  submitThird:   (id, body)                 => publicReq('POST', `/handovers/${id}/submit-third`, body),
  uploadPhoto:   (id, fileBlob, fileName)   => {
    const fd = new FormData();
    fd.append('photo', fileBlob, fileName || 'photo.jpg');
    return publicReq('POST', `/handovers/${id}/upload-photo`, fd, true);
  },
};

// System API (系統用戶管理)
export const systemApi = {
  getEmployees:   (params = {}) => api.get('/system/employees', { params }),
  grantAccess:    (appNumber, role) => api.post('/system/grant', { app_number: appNumber, role }),
  updateUserRole: (id, role) => api.put(`/system/${id}/role`, { role }),
  revokeAccess:   (id) => api.put(`/system/${id}/revoke`),
};

// 特約廠商模組（管理後台 — 需 SSO 登入）
export const appointedUnitsApi = {
  listUnits:        (params = {}) => api.get('/appointed-units/units', { params }),
  getUnit:          (code)        => api.get(`/appointed-units/units/${code}`),
  listMembers:      (code, params = {}) => api.get(`/appointed-units/units/${code}/members`, { params }),
  syncUnitMembers:  (code)        => api.post(`/appointed-units/units/${code}/sync-members`),
  createBindCode:   (code, body)  => api.post(`/appointed-units/units/${code}/bind-codes`, body),
  listBindCodes:    (code)        => api.get(`/appointed-units/units/${code}/bind-codes`),
  revokeBindCode:   (id)          => api.delete(`/appointed-units/bind-codes/${id}`),

  listBindings:     (params = {}) => api.get('/appointed-units/bindings', { params }),
  forceUnbind:      (id)          => api.delete(`/appointed-units/bindings/${id}`),

  // 綁定報表
  bindingReport:    (params = {}) => api.get('/appointed-units/binding-report', { params }),

  createBroadcast:  (body)        => api.post('/appointed-units/broadcasts', body),
  listBroadcasts:   (params = {}) => api.get('/appointed-units/broadcasts', { params }),
  getBroadcast:     (id)          => api.get(`/appointed-units/broadcasts/${id}`),

  syncAllUnits:     ()            => api.post('/appointed-units/sync/units'),
  syncAllMembers:   ()            => api.post('/appointed-units/sync/members'),
  enrichCategories: (body = {})   => api.post('/appointed-units/sync/enrich-categories', body),
  syncStatus:       ()            => api.get('/appointed-units/sync/status'),

  getConfig:        ()            => api.get('/appointed-units/config'),
};

// LIFF 公開 API（不需 SSO Token；axios 攔截器即使帶 Token 不影響）
export const appointedUnitsPublicApi = {
  bindStatus:   (line_user_id)        => api.post('/appointed-units/bind/status', { line_user_id }),
  bindEmployee: (body)                => api.post('/appointed-units/bind/employee', body),
  bindAdmin:    (body)                => api.post('/appointed-units/bind/admin', body),
  unbind:       (line_user_id, reason) => api.post('/appointed-units/bind/unbind', { line_user_id, reason }),
  lookupCode:   (keyword)             => api.post('/appointed-units/bind/lookup-code', { keyword }),
  // 介紹門市 / 介紹人下拉用
  getIntroducerStores: ()             => api.get('/appointed-units/bind/introducer-stores'),
  getIntroducerStaff:  (store_erpid)  => api.get('/appointed-units/bind/introducer-staff', { params: { store_erpid } }),
};

// 分數兌換模組（管理後台 — 需 SSO 登入）
export const pointRedemptionApi = {
  listItems:       ()            => api.get('/point-redemption/items'),
  createItem:      (body)        => api.post('/point-redemption/items', body),
  updateItem:      (id, body)    => api.put(`/point-redemption/items/${id}`, body),
  deleteItem:      (id)          => api.delete(`/point-redemption/items/${id}`),
  listRedemptions: (params = {}) => api.get('/point-redemption/redemptions', { params }),
  approve:         (id)          => api.post(`/point-redemption/redemptions/${id}/approve`),
  reject:          (id, reason)  => api.post(`/point-redemption/redemptions/${id}/reject`, { reason }),
  fulfill:         (id)          => api.post(`/point-redemption/redemptions/${id}/fulfill`),
  getBalance:      (erpid)       => api.get(`/point-redemption/balance/${erpid}`),
};

// 分數加分申請（與兌換相對的方向）— 管理端 + 公開端
export const scoreApplicationApi = {
  // 類型 CRUD
  listTypes:      ()             => api.get('/score-application/types'),
  createType:     (body)         => api.post('/score-application/types', body),
  updateType:     (id, body)     => api.put(`/score-application/types/${id}`, body),
  deleteType:     (id)           => api.delete(`/score-application/types/${id}`),
  // 審核
  listApplications: (params = {}) => api.get('/score-application/applications', { params }),
  approve:        (id, score)    => api.post(`/score-application/applications/${id}/approve`, { score }),
  reject:         (id, reason)   => api.post(`/score-application/applications/${id}/reject`, { reason }),
};

// 分數加分申請 — 員工自助（公開，用 app_number 驗證）
// 走 fetch 避開 axios 401 攔截器自動 logout
const scoreApplyPublicBase = (typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'))
  ? '/api/score-application/public'
  : (import.meta.env.VITE_API_URL || 'https://operation-backend.onrender.com/api') + '/score-application/public';

async function scoreApplyPublicReq(method, path, body, isMultipart) {
  const opts = { method, headers: {} };
  if (body && !isMultipart) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  } else if (isMultipart) {
    opts.body = body;
  }
  const res  = await fetch(`${scoreApplyPublicBase}${path}`, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
  return data;
}

export const scoreApplicationPublicApi = {
  listTypes:   ()                    => scoreApplyPublicReq('GET',  '/types'),
  myList:      (app_number)          => scoreApplyPublicReq('GET',  `/applications?app_number=${encodeURIComponent(app_number)}`),
  submit:      (body)                => scoreApplyPublicReq('POST', '/applications', body),
  uploadAttachment: (fileBlob, fileName) => {
    const fd = new FormData();
    fd.append('file', fileBlob, fileName || 'file');
    return scoreApplyPublicReq('POST', '/applications/upload-attachment', fd, true);
  },
};

// 分數兌換模組（員工自助公開入口 — 不需登入，用 app_number 驗證）
export const pointRedemptionPublicApi = {
  verify:        (app_number)          => api.get('/point-redemption/public/verify', { params: { app_number } }),
  catalog:       (app_number)          => api.get('/point-redemption/public/catalog', { params: app_number ? { app_number } : {} }),
  balance:       (app_number)          => api.get('/point-redemption/public/balance', { params: { app_number } }),
  scoreDetail:   (app_number)          => api.get('/point-redemption/public/score-detail', { params: { app_number } }),
  redeem:        (app_number, item_id, quantity = 1) => api.post('/point-redemption/public/redeem', { app_number, item_id, quantity }),
  myRedemptions: (app_number)          => api.get('/point-redemption/public/redemptions', { params: { app_number } }),
};

// 基本資料模組（電費 / 電話 / 房租 / 自訂 — 含 audit log + LINE 推播）
export const basicDataApi = {
  // 選項
  getStores:        ()            => api.get('/basic-data/options/stores'),
  createStore:      (body)        => api.post('/basic-data/options/stores', body),
  deleteStore:      (erpid)       => api.delete(`/basic-data/options/stores/${encodeURIComponent(erpid)}`),
  getSystemUsers:   ()            => api.get('/basic-data/options/system-users'),
  // 分類
  listCategories:   ()            => api.get('/basic-data/categories'),
  createCategory:   (body)        => api.post('/basic-data/categories', body),
  updateCategory:   (id, body)    => api.patch(`/basic-data/categories/${id}`, body),
  deleteCategory:   (id)          => api.delete(`/basic-data/categories/${id}`),
  // 欄位
  listFields:       (categoryId)         => api.get(`/basic-data/categories/${categoryId}/fields`),
  createField:      (categoryId, body)   => api.post(`/basic-data/categories/${categoryId}/fields`, body),
  updateField:      (id, body)           => api.patch(`/basic-data/fields/${id}`, body),
  deleteField:      (id)                 => api.delete(`/basic-data/fields/${id}`),
  // 資料
  listFacts:        (params = {})        => api.get('/basic-data/facts', { params }),
  createFact:       (body)               => api.post('/basic-data/facts', body),
  updateFact:       (id, body)           => api.patch(`/basic-data/facts/${id}`, body),
  deleteFact:       (id)                 => api.delete(`/basic-data/facts/${id}`),
  // 歷史紀錄
  listHistory:      (params = {})        => api.get('/basic-data/history', { params }),
  // 推播訂閱
  listSubscribers:  ()                   => api.get('/basic-data/subscribers'),
  upsertSubscriber: (body)               => api.post('/basic-data/subscribers', body),
  deleteSubscriber: (id)                 => api.delete(`/basic-data/subscribers/${id}`),
};

// 排程推播模組（自訂排程 + 變數展開 + 個人/角色群收件人）
export const scheduledNotifyApi = {
  // 輔助
  getSystemUsers: () => api.get('/scheduled-notify/options/system-users'),
  getRoles:       () => api.get('/scheduled-notify/options/roles'),
  getVariables:   () => api.get('/scheduled-notify/options/variables'),
  preview:        (body) => api.post('/scheduled-notify/preview', body),
  // CRUD
  list:    ()           => api.get('/scheduled-notify'),
  get:     (id)         => api.get(`/scheduled-notify/${id}`),
  create:  (body)       => api.post('/scheduled-notify', body),
  update:  (id, body)   => api.patch(`/scheduled-notify/${id}`, body),
  remove:  (id)         => api.delete(`/scheduled-notify/${id}`),
  // 立即執行
  runNow:  (id)         => api.post(`/scheduled-notify/${id}/run-now`),
  // 歷史紀錄
  listLogs:    (id)     => api.get(`/scheduled-notify/${id}/logs`),
  listAllLogs: ()       => api.get('/scheduled-notify/logs/all'),
};

// 廠商請款（系統人員端）
export const vendorPaymentApi = {
  // 廠商入口 V1（2026-10-20）：分配門市（會計可調整）、上傳附件
  targets:         ()          => api.get('/vendor-payment/targets'),
  saveAllocations: (id, rows)  => api.put(`/vendor-payment/requests/${id}/allocations`, { rows }),
  split:           (id)        => api.post(`/vendor-payment/requests/${id}/split`, {}, { timeout: 120000 }),
  splitStore:      (id, code, store_erpid) => api.put(`/vendor-payment/requests/${id}/split-store`, { code, store_erpid }, { timeout: 120000 }),
  uploadFile:      (id, file, file_type) => { const fd = new FormData(); fd.append('file', file); return api.post(`/vendor-payment/requests/${id}/upload?file_type=${file_type}`, fd, { headers: { 'Content-Type': 'multipart/form-data' } }); },
  // 排出款（2026-10-20）：出款日期＋出款銀行 → 今日出款 → 元大 Excel → 已出款
  payoutBanks:      (all = false) => api.get('/vendor-payment/payout-banks', { params: all ? { all: 1 } : {} }),
  savePayoutBank:   (id, body)    => (id ? api.patch(`/vendor-payment/payout-banks/${id}`, body) : api.post('/vendor-payment/payout-banks', body)),
  setPayout:        (id, body)    => api.put(`/vendor-payment/requests/${id}/payout`, body),
  payoutDay:        (date)        => api.get('/vendor-payment/payouts/day', { params: date ? { date } : {} }),
  payoutUpcoming:   (days = 14)   => api.get('/vendor-payment/payouts/upcoming', { params: { days } }),
  payoutUnscheduled: ()           => api.get('/vendor-payment/payouts/unscheduled'),
  payoutExportLog:  ()            => api.get('/vendor-payment/payouts/export-log'),
  exportPayout:     (body)        => api.post('/vendor-payment/payouts/export', body, { responseType: 'blob' }),
  markPayoutsPaid:  (ids)         => api.post('/vendor-payment/payouts/mark-paid', { ids }),
  payoutNotifyTest: ()            => api.post('/vendor-payment/payouts/notify-test'),
  // 公司付款方資料
  getCompanyProfile:    ()           => api.get('/vendor-payment/company-profile'),
  upsertCompanyProfile: (body)       => api.put('/vendor-payment/company-profile', body),
  // 銀行帳號
  listBankAccounts:     (sourceId)            => api.get(`/vendor-payment/sources/${sourceId}/bank-accounts`),
  createBankAccount:    (sourceId, body)      => api.post(`/vendor-payment/sources/${sourceId}/bank-accounts`, body),
  updateBankAccount:    (id, body)            => api.patch(`/vendor-payment/bank-accounts/${id}`, body),
  deleteBankAccount:    (id)                  => api.delete(`/vendor-payment/bank-accounts/${id}`),
  // 請款單
  listRequests:         (params = {})         => api.get('/vendor-payment/requests', { params }),
  pendingCount:         (source_system = 'external') => api.get('/vendor-payment/pending-count', { params: { source_system } }),
  getRequest:           (id)                  => api.get(`/vendor-payment/requests/${id}`),
  createRequest:        (body)                => api.post('/vendor-payment/requests', body),
  updateRequest:        (id, body)            => api.patch(`/vendor-payment/requests/${id}`, body),
  deleteRequest:        (id)                  => api.delete(`/vendor-payment/requests/${id}`),
  submitRequest:        (id)                  => api.post(`/vendor-payment/requests/${id}/submit`),
  approveRequest:       (id, accounting)      => api.post(`/vendor-payment/requests/${id}/approve`, accounting ? { accounting } : {}),
  setAccounting:        (id, body)            => api.patch(`/vendor-payment/requests/${id}/accounting`, body),
  setInternalNote:      (id, note)            => api.patch(`/vendor-payment/requests/${id}/internal-note`, { internal_note: note }),   // 樂活內部備註（2026-12-11）
  rejectRequest:        (id, reason)          => api.post(`/vendor-payment/requests/${id}/reject`, { reason }),
  markPaid:             (id)                  => api.post(`/vendor-payment/requests/${id}/mark-paid`),
  // 附件
  addFile:              (id, body)            => api.post(`/vendor-payment/requests/${id}/files`, body),
  deleteFile:           (id)                  => api.delete(`/vendor-payment/files/${id}`),
  // 發票
  addInvoice:           (id, body)            => api.post(`/vendor-payment/requests/${id}/invoices`, body),
  updateInvoice:        (id, body)            => api.patch(`/vendor-payment/invoices/${id}`, body),
  deleteInvoice:        (id)                  => api.delete(`/vendor-payment/invoices/${id}`),
};

// 營運管理 → 廠商管理（2026-10-20）：新建廠商＋帳號密碼＋出款資訊
// 金流 → 銀存彙整（2026-11）
// 金流 → 銀存審核（2026-11-24）：門市「營運工具 → 銀存回報」上繳的現金，審核＋現金銀存專用本子自動對帳
export const cashDepositApi = {
  overview:   (ym)        => api.get('/cash-deposit/overview', { params: { ym }, timeout: 120000 }),
  deposits:   (params)    => api.get('/cash-deposit/deposits', { params }),
  deposit:    (id)        => api.get(`/cash-deposit/deposits/${id}`),
  candidates: (id)        => api.get(`/cash-deposit/deposits/${id}/candidates`),
  review:     (id, b)     => api.post(`/cash-deposit/deposits/${id}/review`, b),
  settlements: (params)   => api.get('/cash-deposit/settlements', { params }),
  adjust:     (id, b)     => api.post(`/cash-deposit/settlements/${id}/adjust`, b),
  reconcile:  ()          => api.post('/cash-deposit/reconcile', {}, { timeout: 180000 }),
  unmatched:  (from)      => api.get('/cash-deposit/unmatched-book', { params: { from } }),
  cashBooks:  ()          => api.get('/cash-deposit/cash-books'),
  setCashBooks: (ids)     => api.put('/cash-deposit/cash-books', { ids }),
  settings:   ()          => api.get('/cash-deposit/settings'),
  saveSettings: (b)       => api.put('/cash-deposit/settings', b),
  sync:       (backfill)  => api.post('/cash-deposit/sync', { backfill: !!backfill }, { timeout: 180000 }),
};

export const bankLedgerApi = {
  meta:          ()            => api.get('/bank-ledger/meta'),
  accounts:      ()            => api.get('/bank-ledger/accounts'),
  createAccount: (b)           => api.post('/bank-ledger/accounts', b),
  updateAccount: (id, b)       => api.patch(`/bank-ledger/accounts/${id}`, b),
  importFile:    (file, accountId) => { const fd = new FormData(); fd.append('file', file); if (accountId) fd.append('account_id', accountId); return api.post('/bank-ledger/import', fd, { timeout: 180000 }); },
  imports:       (accountId)   => api.get('/bank-ledger/imports', { params: accountId ? { account_id: accountId } : {} }),
  undoImport:    (id)          => api.delete(`/bank-ledger/imports/${id}`),
  txns:          (params)      => api.get('/bank-ledger/txns', { params, timeout: 120000 }),
  updateTxn:     (id, b)       => api.patch(`/bank-ledger/txns/${id}`, b),
  createTxn:     (b)           => api.post('/bank-ledger/txns', b),
  editTxn:       (id, b)       => api.put(`/bank-ledger/txns/${id}`, b),
  deleteTxn:     (id)          => api.delete(`/bank-ledger/txns/${id}`),
  addCategory:   (name)        => api.post('/bank-ledger/categories', { name }),
  delCategory:   (name)        => api.delete(`/bank-ledger/categories/${encodeURIComponent(name)}`),
  bulk:          (ids, b)      => api.post('/bank-ledger/txns/bulk', { ids, ...b }),
  rules:         ()            => api.get('/bank-ledger/rules'),
  addRule:       (b)           => api.post('/bank-ledger/rules', b),
  delRule:       (id)          => api.delete(`/bank-ledger/rules/${id}`),
  reapply:       ()            => api.post('/bank-ledger/rules/reapply', {}, { timeout: 180000 }),
  verify:        (id)          => api.get(`/bank-ledger/accounts/${id}/verify`),
  credStatus:    ()            => api.get('/bank-ledger/cred/status'),
  credPin:       (b)           => api.post('/bank-ledger/cred/pin', b),
  credCheck:     (pin)         => api.post('/bank-ledger/cred/check', { pin }),
  credReveal:    (id, pin)     => api.post(`/bank-ledger/accounts/${id}/cred/reveal`, { pin }),
  credSave:      (id, pin, fields) => api.put(`/bank-ledger/accounts/${id}/cred`, { pin, fields }),
  storeDeposits: (ym, cats)    => api.get('/bank-ledger/summary/store-deposits', { params: { ym, categories: (cats || []).join(',') } }),
};

// 零用金管理（2026-11）
export const pettyCashApi = {
  funds:       (all)        => api.get('/petty-cash/funds', { params: all ? { all: '1' } : {} }),
  stores:      ()           => api.get('/petty-cash/stores'),
  subjects:    ()           => api.get('/petty-cash/subjects'),
  createFund:  (body)       => api.post('/petty-cash/funds', body),
  updateFund:  (id, body)   => api.patch(`/petty-cash/funds/${id}`, body),
  setBalance:  (id, body)   => api.post(`/petty-cash/funds/${id}/balance`, body),   // 零用金帳戶餘額（只記錄，不算收支；2026-12-11）
  balanceHistory: (id)      => api.get(`/petty-cash/funds/${id}/balances`),
  txns:        (params)     => api.get('/petty-cash/txns', { params }),
  createTxn:   (body)       => api.post('/petty-cash/txns', body),
  updateTxn:   (id, body)   => api.patch(`/petty-cash/txns/${id}`, body),
  voidTxn:     (id, reason) => api.post(`/petty-cash/txns/${id}/void`, { reason }),
  files:       (id)         => api.get(`/petty-cash/txns/${id}/files`),
  uploadFiles: (id, files)  => { const fd = new FormData(); for (const f of files) fd.append('files', f); return api.post(`/petty-cash/txns/${id}/files`, fd, { headers: { 'Content-Type': 'multipart/form-data' } }); },
  deleteFile:  (fileId)     => api.delete(`/petty-cash/files/${fileId}`),   // 單據標作廢（後端 voidOne，檔案留著）
};

export const vendorManageApi = {
  list:       ()                 => api.get('/vendor-manage'),
  create:     (body)             => api.post('/vendor-manage', body),
  update:     (id, body)         => api.patch(`/vendor-manage/${id}`, body),
  account:    (id, body)         => api.put(`/vendor-manage/${id}/account`, body),
  addBank:    (id, body)         => api.post(`/vendor-manage/${id}/banks`, body),
  updateBank: (id, bankId, body) => api.patch(`/vendor-manage/${id}/banks/${bankId}`, body),
  deleteBank: (id, bankId)       => api.delete(`/vendor-manage/${id}/banks/${bankId}`),
  order:      (ids)              => api.put('/vendor-manage/order', { ids }),
};

// 廠商管理 → 會計事務所（2026-12-11）
export const accountingFirmsApi = {
  list:        ()          => api.get('/accounting-firms'),
  units:       ()          => api.get('/accounting-firms/insure-units'),
  logs:        (id)        => api.get(`/accounting-firms/${id}/logs`),
  create:      (body)      => api.post('/accounting-firms', body),
  update:      (id, body)  => api.patch(`/accounting-firms/${id}`, body),
  account:     (id, body)  => api.put(`/accounting-firms/${id}/account`, body),
};

// 會計師入口（獨立 JWT，2026-12-11）
const accountantBase = axios.create({
  baseURL: (() => {
    const isLocalhost = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
    return isLocalhost ? '/api/accountant' : (import.meta.env.VITE_API_URL ? import.meta.env.VITE_API_URL.replace('/api', '/api/accountant') : 'https://operation-backend.onrender.com/api/accountant');
  })(),
  timeout: 40000,
  headers: { 'Content-Type': 'application/json' },
});
accountantBase.interceptors.request.use((config) => { const t = localStorage.getItem('accountant_token'); if (t) config.headers.Authorization = `Bearer ${t}`; return config; });
accountantBase.interceptors.response.use((r) => r.data, (error) => {
  if (error.response?.status === 401 && !String(error.config?.url || '').includes('/login')) { localStorage.removeItem('accountant_token'); window.location.href = '/accountant/login'; }
  return Promise.reject(error.response?.data || { message: '網路連線異常' });
});
export const accountantApi = {
  login:   (username, password) => accountantBase.post('/login', { username, password }),
  me:      ()                   => accountantBase.get('/me'),
  locked:  (year)               => accountantBase.get('/locked', { params: { year } }),
  roster:  (keys, purpose)      => accountantBase.get('/roster', { params: { keys: keys.join(','), purpose } }),
  fileUrl: (id)                 => accountantBase.get(`/files/${id}/url`),
  whList:   (year)               => accountantBase.get('/withholding', { params: { year } }),
  whUrl:    (id)                 => accountantBase.get(`/withholding/${id}/url`),
  whUpload: (body)               => accountantBase.post('/withholding', body, { timeout: 120000 }),
};

// 人事工具：離職後續（2026-10-20；資料在市場部）
export const hrToolApi = {
  list:        (status = 'open') => api.get('/hr-tool/list', { params: { status } }),
  get:         (id)              => api.get(`/hr-tool/${id}`),
  action:      (id, body)        => api.post(`/hr-tool/${id}/action`, body),
  settings:    ()                => api.get('/hr-tool/settings'),
  saveSettings:(body)            => api.put('/hr-tool/settings', body),
  handovers:   (params = {})     => api.get('/hr-tool/handovers', { params }),
  handover:    (id)              => api.get(`/hr-tool/handovers/${id}`),
  handoverTemplates:     ()      => api.get('/hr-tool/handover-templates'),
  saveHandoverTemplates: (items) => api.put('/hr-tool/handover-templates', { items }),
};

// 匯款批次（S2：元大格式 + 進項發票）
export const paymentBatchApi = {
  // 批次
  listBatches:    (params = {})  => api.get('/payment-batch/batches', { params }),
  getBatch:       (id)           => api.get(`/payment-batch/batches/${id}`),
  createBatch:    (body)         => api.post('/payment-batch/batches', body),
  cancelBatch:    (id, reason)   => api.post(`/payment-batch/batches/${id}/cancel`, { reason }),
  markPaid:       (id)           => api.post(`/payment-batch/batches/${id}/mark-paid`),
  // 可加入批次的請款
  listEligible:   (params = {})  => api.get('/payment-batch/eligible-requests', { params }),
  // 匯出 url（直接給 a tag 下載，需含 token 在 header → 用 fetch 包）
  exportBatchUrl: (id)           => `/payment-batch/batches/${id}/export`,
  exportInputInvoiceUrl: (period) => `/payment-batch/input-invoices/export?period=${period}`,
  // 進項發票
  listInputInvoices: (period)    => api.get('/payment-batch/input-invoices', { params: { period } }),
  listExportLog:     ()          => api.get('/payment-batch/input-invoices/export-log'),
};

// 分權系統（角色 / 模組 / 權限設定）
export const permissionsApi = {
  getMyModules:    () => api.get('/permissions/my-modules'),
  listRoles:       () => api.get('/permissions/roles'),
  listModules:     () => api.get('/permissions/modules'),
  listPermissions: () => api.get('/permissions/permissions'),
  setPermission:   (body)  => api.put('/permissions/permission', body),
  setBulk:         (items) => api.put('/permissions/permissions/bulk', { items }),
};

// 門市月報（營運部帳本，2026-10-20）
export const ledgerApi = {
  accounts:   ()          => api.get('/ledger/accounts'),
  storeProfile:(store, ym)=> api.get('/ledger/store-profile', { params: { store, ym } }),
  addFixed:   (body)      => api.post('/ledger/fixed', body),
  delFixed:   (id)        => api.delete(`/ledger/fixed/${id}`),
  updFixed:   (id, body)  => api.patch(`/ledger/fixed/${id}`, body),
  addHolder:  (body)      => api.post('/ledger/shareholders', body),
  patchHolder:(id, body)  => api.patch(`/ledger/shareholders/${id}`, body),
  delHolder:  (id)        => api.delete(`/ledger/shareholders/${id}`),
  holderRoster: (force)   => api.get('/ledger/shareholder-roster', { params: force ? { force: 1 } : {} }),
  setHolderGroup: (erpid) => api.put('/ledger/shareholder-roster/group', { erpid }),
  mapCheckSubject: (id, store) => api.patch(`/ledger/check-subjects/${id}`, { store_erpid: store }),
  linkCheckBatch: (id, contract_id) => api.patch(`/ledger/check-batches/${id}`, { contract_id }),
  overview:   (ym)        => api.get('/ledger/overview', { params: { ym }, timeout: 180000 }),
  report:     (ym, store) => api.get('/ledger/report', { params: { ym, store }, timeout: 120000 }),
  manual:     (body)      => api.post('/ledger/manual', body),
  voidManual: (id)        => api.delete(`/ledger/manual/${id}`),
  retained:   (body)      => api.post('/ledger/report/retained', body),
  fixed:      (store)     => api.get('/ledger/fixed', { params: { store } }),
  audit:      (ym, fresh) => api.get('/ledger/audit', { params: { ym, fresh: fresh ? 1 : undefined }, timeout: 240000 }),
  auditAck:   (body)      => api.post('/ledger/audit/ack', body),
  auditUnack: (id)        => api.delete(`/ledger/audit/ack/${id}`),
  auditExplain: (body)    => api.post('/ledger/audit/explain', body, { timeout: 120000 }),
  status:     (body)      => api.post('/ledger/report/status', body, { timeout: 240000 }),
  returnItem: (body)      => api.post('/ledger/report/return-item', body),   // 總經理退回的項目逐項確認
  reviewerNote: (body)    => api.post('/ledger/report/reviewer-note', body),
  mapping:    ()          => api.get('/ledger/mapping'),
  mapSource:  (id, code)  => api.patch(`/ledger/mapping/source/${id}`, { ledger_code: code }),
  mapCategory:(id, code)  => api.patch(`/ledger/mapping/category/${id}`, { ledger_code: code }),
  addAccount: (body)      => api.post('/ledger/accounts', body),
  storehouseMap:    ()     => api.get('/ledger/storehouse-map'),
  lineDetail:   (params)    => api.get('/ledger/line-detail', { params }),
  billPosting:  (id)        => api.get(`/ledger/bill/${id}`),
  allocPatch:   (id, body)  => api.patch(`/ledger/allocation/${id}`, body),
  allocSchedule:(id, body)  => api.post(`/ledger/allocation/${id}/schedule`, body),
  postingPreview:(params)   => api.get('/ledger/posting-preview', { params }),
  book:         (params)    => api.get('/ledger/book', { params, timeout: 120000 }),
  amortList: (store) => api.get('/ledger/amortize', { params: store ? { store } : {} }),
  amortAdd:  (body)  => api.post('/ledger/amortize', body),
  amortDel:  (group) => api.delete(`/ledger/amortize/${group}`),
  // 會計科目（2026-10-21）
  subjects:      (all) => api.get('/ledger/subjects', { params: all ? { all: 1 } : {} }),
  subjectAdd:    (body) => api.post('/ledger/subjects', body),
  subjectPatch:  (id, body) => api.patch(`/ledger/subjects/${id}`, body),
  manualSubject: (id, subject_id) => api.patch(`/ledger/manual/${id}/subject`, { subject_id }),
  billSubject:   (id, subject_id) => api.patch(`/ledger/bill/${id}/subject`, { subject_id }),
  // 原始憑證（2026-10-21；只有營運部／超級管理員）
  vouchers:      (ref_type, ref_id) => api.get('/ledger/vouchers', { params: { ref_type, ref_id } }),
  voucherUpload: (ref_type, ref_id, files, note) => { const fd = new FormData(); fd.append('ref_type', ref_type); fd.append('ref_id', ref_id); if (note) fd.append('note', note); [...files].forEach((f) => fd.append('files', f)); return api.post('/ledger/vouchers', fd, { timeout: 120000 }); },
  voucherVoid:   (id) => api.delete(`/ledger/vouchers/${id}`),
  setStorehouseMap: (body) => api.put('/ledger/storehouse-map', body),
  // 2026-10-20：刷卡手續費費率、Excel 匯入
  cardFeeRates: (ym)      => api.get('/ledger/card-fee-rates', { params: { ym }, timeout: 120000 }),
  saveCardFeeRates: (rates) => api.put('/ledger/card-fee-rates', { rates }),
  importTemplate: ()      => api.get('/ledger/import/template', { responseType: 'blob' }),
  importExcel: (file, dry) => { const fd = new FormData(); fd.append('file', file); return api.post(`/ledger/import${dry ? '?dry=1' : ''}`, fd, { headers: { 'Content-Type': 'multipart/form-data' } }); },
  patchAccount:(code, b)  => api.patch(`/ledger/accounts/${code}`, b),
  accountsAll: ()         => api.get('/ledger/accounts', { params: { all: '1' } }),
  delAccount: (code)      => api.delete(`/ledger/accounts/${code}`),
  subjectDel: (id)        => api.delete(`/ledger/subjects/${id}`),
};

// 結帳資料（門市每月繳交清點；代理市場部，2026-10-21）
export const closingApi = {
  overview:   (ym)             => api.get('/closing/overview', { params: { ym } }),
  byStore:    (store, ym)      => api.get('/closing/by-store', { params: { store, ym } }),
  submission: (id, refresh)    => api.get(`/closing/submissions/${id}`, { params: refresh ? { refresh: 1 } : {}, timeout: 90000 }),
  checkItem:  (id, item, b)    => api.put(`/closing/submissions/${id}/items/${item}`, b),
  checkBagReturn: (id, rid, b) => api.put(`/closing/submissions/${id}/order-returns/${rid}`, b),   // 退貨袋逐支清點
  setStatus:  (id, b)          => api.post(`/closing/submissions/${id}/status`, b),
  rating:     (id, b)          => api.post(`/closing/submissions/${id}/rating`, b),   // 會計評價（2026-10-21，店長評核讀）
  receipt:    (payId, b)       => api.put(`/closing/receipts/${payId}`, b),
  upload:     (data)           => api.post('/closing/upload', { data }, { timeout: 60000 }),
  templates:  ()               => api.get('/closing/templates'),
  saveTemplates: (items)       => api.put('/closing/templates', { items }),
  settings:   ()               => api.get('/closing/settings'),
  saveSettings: (b)            => api.put('/closing/settings', b),
};

export default api;

// 規範系統（主檔、版本、送審審核、引用條文扣分）
// 失敗時一律回 { success:false, message }，畫面才看得到錯誤訊息（不會變成沒反應）
const safeApi = (obj) => Object.fromEntries(Object.entries(obj).map(([k, fn]) => [k, (...args) =>
  fn(...args).catch(e => ({ success: false, message: e?.message || '連線失敗，請稍後再試', code: e?.code, lock: e?.lock }))]));   // code／lock：規範編輯鎖（2026-11-09）
export const regulationApi = safeApi({
  list:          (params = {})       => api.get('/regulations', { params }),
  categories:    ()                  => api.get('/regulations/categories'),
  get:           (id)                => api.get(`/regulations/${id}`),
  clauses:       (q, regulation_id)  => api.get('/regulations/clauses', { params: { q, regulation_id } }),
  version:       (vid)               => api.get(`/regulations/versions/${vid}`),
  newRegulation: (body)              => api.post('/regulations/new', body),
  startDraft:    (id, body = {})     => api.post(`/regulations/${id}/draft`, body),
  wantEdit:      (id)                => api.post(`/regulations/${id}/want-edit`),
  restore:       (vid)               => api.post(`/regulations/versions/${vid}/restore`),
  expiredDrafts: ()                  => api.get('/regulations/drafts/expired'),
  drafts:        ()                  => api.get('/regulations/drafts/list'),
  saveDraft:     (vid, body)         => api.put(`/regulations/versions/${vid}`, body),
  preview:       (vid)               => api.post(`/regulations/versions/${vid}/preview`),
  submit:        (vid)               => api.post(`/regulations/versions/${vid}/submit`, {}, { timeout: 90000 }),
  discard:       (vid)               => api.post(`/regulations/versions/${vid}/discard`),
  reviews:       (status = 'pending') => api.get('/regulations/reviews/list', { params: { status } }),
  review:        (vid)               => api.get(`/regulations/reviews/${vid}`),
  approve:       (vid, body)         => api.post(`/regulations/reviews/${vid}/approve`, body, { timeout: 60000 }),
  returnBack:    (vid, reason)       => api.post(`/regulations/reviews/${vid}/return`, { reason }),
  approveLow:    ()                  => api.post('/regulations/reviews/approve-low', {}, { timeout: 120000 }),
  employees:     (q)                 => api.get('/regulations/employees/search', { params: { q } }),
  deductions:    (params = {})       => api.get('/regulations/deductions', { params }),
  createDeduction:(body)             => api.post('/regulations/deductions', body),
  approveDeduction:(id)              => api.post(`/regulations/deductions/${id}/approve`, {}, { timeout: 30000 }),
  rejectDeduction:(id, reason)       => api.post(`/regulations/deductions/${id}/reject`, { reason }),
  settings:      ()                  => api.get('/regulations/settings'),
  setReviewer:   (erpid)             => api.put('/regulations/settings/reviewer', { erpid }),
  proposeRule:   ()                  => api.get('/regulations/settings/propose'),
  setProposeRule:(body)              => api.put('/regulations/settings/propose', body),
  importFromMap: ()                  => api.post('/regulations/import'),
  upload:        (file)              => { const fd = new FormData(); fd.append('file', file); return api.post('/regulations/upload', fd, { timeout: 60000 }); },
  importDocx:    (file, title)       => { const fd = new FormData(); fd.append('file', file); if (title) fd.append('title', title); return api.post('/regulations/import-docx', fd, { timeout: 120000 }); },
  importDocxJob: (job)               => api.get(`/regulations/import-docx/${job}`),
  refList:       (q)                 => api.get('/regulations', { params: { q, limit: 40 } }),
  refGenerate:   (body)              => api.post('/regulations/ref-generate', body),
  refGenerateJob:(job)               => api.get(`/regulations/ref-generate/${job}`),
  refClarify:    (body)              => api.post('/regulations/ref-generate/clarify', body, { timeout: 130000 }),
  assistClarify: (vid, body)         => api.post(`/regulations/versions/${vid}/assist/clarify`, body, { timeout: 60000 }),
  assist:        (vid, body)         => api.post(`/regulations/versions/${vid}/assist`, body, { timeout: 200000 }),
  chooseOption:  (vid, log_index, key) => api.post(`/regulations/versions/${vid}/assist/choose`, { log_index, key }),
  aiCheck:       (vid)               => api.post(`/regulations/versions/${vid}/ai-check`, {}, { timeout: 200000 }),
  resolveIssue:  (vid, iid, body)    => api.post(`/regulations/versions/${vid}/ai-check/${iid}/resolve`, body),
  fixIssue:      (vid, iid, body)    => api.post(`/regulations/versions/${vid}/ai-check/${iid}/fix`, body, { timeout: 120000 }),
  lookupClauses: (codes)             => api.get('/regulations/clauses/lookup', { params: { codes: codes.join(',') } }),
  relatedDraft:  (vid, body)         => api.post(`/regulations/versions/${vid}/related/draft`, body, { timeout: 130000 }),
  relatedApply:  (regId, body)       => api.post(`/regulations/${regId}/related-apply`, body, { timeout: 130000 }),
  findings:      (status = 'open', regulation_id) => api.get('/regulations/audit/findings', { params: { status, regulation_id } }),
  runAudit:      (body = {})         => api.post('/regulations/audit/run', body),
  runMeta:       (body = {})         => api.post('/regulations/audit/meta/run', body),
  metaDraftAll:  ()                  => api.post('/regulations/audit/meta/draft-all', {}, { timeout: 300000 }),
  ignoreFinding: (id, reason)        => api.post(`/regulations/audit/findings/${id}/ignore`, { reason }),
  draftFromFinding: (id)             => api.post(`/regulations/audit/findings/${id}/draft`, {}, { timeout: 30000 }),
  questions:     (found)             => api.get('/regulations/questions', { params: { found } }),
});

// 推播連結進入的規範審核（不需登入）：ticket＝推播連結上的 t（24 小時、只限現任審核人），用 header 帶不放網址（2026-11-09）
export const regulationReviewApi = (ticket) => {
  const h = { headers: { 'x-review-ticket': ticket } };
  return safeApi({
    me:         ()            => api.get('/regulations-review/me', h),
    reviews:    ()            => api.get('/regulations-review/list', h),
    review:     (vid)         => api.get(`/regulations-review/${vid}`, h),
    approve:    (vid, body)   => api.post(`/regulations-review/${vid}/approve`, { doc: body?.doc, notify_staff: body?.notify_staff, notice: body?.notice }, { ...h, timeout: 90000 }),
    returnBack: (vid, reason) => api.post(`/regulations-review/${vid}/return`, { reason }, h),
    approveLow: ()            => api.post('/regulations-review/approve-low', {}, { ...h, timeout: 120000 }),
  });
};
// App「查規範」人員提出新增／修改規範（左手稱號符合才可以）；方法名稱跟 regulationApi 一樣，給 EditorView 共用
export const regulationProposeApi = (app) => {
  const q = { params: { app_number: app } }, b = (x = {}) => ({ ...x, app_number: app });
  return safeApi({
    me:            ()             => api.get('/regulations-public/propose/me', q),
    newRegulation: (body)         => api.post('/regulations-public/propose/new', b(body)),
    startDraft:    (id)           => api.post(`/regulations-public/propose/${id}/draft`, b()),
    lock:          (id)           => api.get(`/regulations-public/propose/${id}/lock`, q),
    wantEdit:      (id)           => api.post(`/regulations-public/propose/${id}/want-edit`, b()),
    version:       (vid)          => api.get(`/regulations-public/propose/versions/${vid}`, q),
    saveDraft:     (vid, body)    => api.put(`/regulations-public/propose/versions/${vid}`, b(body)),
    preview:       (vid)          => api.post(`/regulations-public/propose/versions/${vid}/preview`, b()),
    submit:        (vid)          => api.post(`/regulations-public/propose/versions/${vid}/submit`, b(), { timeout: 90000 }),
    discard:       (vid)          => api.post(`/regulations-public/propose/versions/${vid}/discard`, b()),
    upload:        (file)         => { const fd = new FormData(); fd.append('file', file); return api.post('/regulations-public/propose/upload', fd, { ...q, timeout: 60000 }); },
    importDocx:    (file, title)  => { const fd = new FormData(); fd.append('file', file); if (title) fd.append('title', title); return api.post('/regulations-public/propose/import-docx', fd, { ...q, timeout: 120000 }); },
    importDocxJob: (job)          => api.get(`/regulations-public/propose/import-docx/${job}`, q),
    refList:       (qq)           => api.get('/regulations-public/propose/ref-list', { params: { app_number: app, q: qq } }),
    refGenerate:   (body)         => api.post('/regulations-public/propose/ref-generate', b(body)),
    refGenerateJob:(job)          => api.get(`/regulations-public/propose/ref-generate/${job}`, q),
    refClarify:    (body)         => api.post('/regulations-public/propose/ref-generate/clarify', b(body), { timeout: 130000 }),
    assistClarify: (vid, body)    => api.post(`/regulations-public/propose/versions/${vid}/assist/clarify`, b(body), { timeout: 60000 }),
    assist:        (vid, body)    => api.post(`/regulations-public/propose/versions/${vid}/assist`, b(body), { timeout: 200000 }),
    chooseOption:  (vid, log_index, key) => api.post(`/regulations-public/propose/versions/${vid}/assist/choose`, b({ log_index, key })),
    aiCheck:       (vid)          => api.post(`/regulations-public/propose/versions/${vid}/ai-check`, b(), { timeout: 200000 }),
    resolveIssue:  (vid, iid, body) => api.post(`/regulations-public/propose/versions/${vid}/ai-check/${iid}/resolve`, b(body)),
    fixIssue:      (vid, iid, body) => api.post(`/regulations-public/propose/versions/${vid}/ai-check/${iid}/fix`, b(body), { timeout: 120000 }),
    lookupClauses: (codes)        => api.get('/regulations-public/propose/clauses/lookup', { params: { app_number: app, codes: codes.join(',') } }),
    relatedDraft:  (vid, body)    => api.post(`/regulations-public/propose/versions/${vid}/related/draft`, b(body), { timeout: 130000 }),
    relatedApply:  (regId, body)  => api.post(`/regulations-public/propose/${regId}/related-apply`, b(body), { timeout: 130000 }),
  });
};

// 人員「查規範」（不需登入，用 APP 編號確認身分）
export const regulationPublicApi = safeApi({
  verify:       (app)                 => api.get('/regulations-public/verify', { params: { app_number: app } }),
  list:         (app, all)            => api.get('/regulations-public/list', { params: { app_number: app, all: all ? 1 : undefined } }),
  search:       (app, q, all)         => api.get('/regulations-public/search', { params: { app_number: app, q, all: all ? 1 : undefined } }),
  regulation:   (app, id)             => api.get(`/regulations-public/regulation/${id}`, { params: { app_number: app } }),
  recent:       (app, days = 30)      => api.get('/regulations-public/recent', { params: { app_number: app, days } }),
  myDeductions: (app)                 => api.get('/regulations-public/my-deductions', { params: { app_number: app } }),
  ask:          (app, question, history) => api.post('/regulations-public/ask', { app_number: app, question, history }, { timeout: 120000 }),
  feedback:     (app, id, helpful)    => api.post('/regulations-public/feedback', { app_number: app, id, helpful }),
});
