// App.jsx
// 營運部系統路由設定與入口

import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { VendorAuthProvider, useVendorAuth } from './contexts/VendorAuthContext';
import Layout from './components/Layout';
import LoginPage from './pages/auth/LoginPage';
import SsoPage   from './pages/auth/SsoPage';
import DashboardPage from './pages/dashboard/DashboardPage';
import PersonnelPage from './pages/personnel/PersonnelPage';
import BillingPage             from './pages/billing/BillingPage';
import BillingDeptSummaryPage  from './pages/billing/BillingDeptSummaryPage';
import BillingV2Page           from './pages/billing/BillingV2Page';
import BillingReportPage       from './pages/billing/BillingReportPage';
import BillingAdPage           from './pages/billing/BillingAdPage';
import MonthlyReportPage       from './pages/monthlyReport/MonthlyReportPage';
import StoreProfilePage        from './pages/monthlyReport/StoreProfilePage';
import ClosingAdminPage        from './pages/closing/ClosingAdminPage';
import ChecksPage        from './pages/checks/ChecksPage';
import RecruitmentPage   from './pages/recruitment/RecruitmentPage';
import SalesEventsPage   from './pages/salesEvents/SalesEventsPage';
import RecurringExpensesPage from './pages/recurringExpenses/RecurringExpensesPage';
import CompanyProfilePage    from './pages/companyProfile/CompanyProfilePage';
import SystemUpdatesPage     from './pages/systemUpdates/SystemUpdatesPage';
import ContractsPage         from './pages/contracts/ContractsPage';
import QuestsPage           from './pages/quests/QuestsPage';
import AppointedUnitsPage   from './pages/appointedUnits/AppointedUnitsPage';
import AppointedUnitBindLiff from './pages/appointedUnits/AppointedUnitBindLiff';
import ProcessesHubPage    from './pages/processes/ProcessesHubPage';
import HandoverListPage    from './pages/processes/HandoverListPage';   // 門市交接表＝市場部那套（2026-10-20 合併）
import HrToolPage          from './pages/hrTool/HrToolPage';
import PayrollPage         from './pages/payroll/PayrollPage';
import ReportAiPage        from './pages/reportAi/ReportAiPage';
import LiveReportSettingsPage from './pages/liveReport/LiveReportSettingsPage';
import RegulationsPage     from './pages/regulations/RegulationsPage';
import RulesPage           from './pages/regulations/RulesPage';
import RegReviewPage       from './pages/regulations/RegReviewPage';
import VendorManagePage    from './pages/vendorManage/VendorManagePage';
import LedgerSubjectsPage  from './pages/ledgerSubjects/LedgerSubjectsPage';
import PettyCashPage       from './pages/pettyCash/PettyCashPage';
import BankLedgerPage      from './pages/bankLedger/BankLedgerPage';
import CashDepositReviewPage from './pages/bankLedger/CashDepositReviewPage';
import PointRedeemPage      from './pages/pointRedemption/PointRedeemPage';
import PointRedeemAdminPage from './pages/pointRedemption/PointRedeemAdminPage';
import BasicDataPage        from './pages/basicData/BasicDataPage';
import ScheduledNotifyPage  from './pages/scheduledNotify/ScheduledNotifyPage';
import ErpItemSchedulePage from './pages/erpItemSchedule/ErpItemSchedulePage';   // ERP 品項排程（晶碩活動匯入，2026-11-30 從企劃部平台搬來）
import PermissionsPage      from './pages/permissions/PermissionsPage';

// 廠商後台
import VendorLoginPage    from './pages/vendor/VendorLoginPage';
import AccountantPortal, { AccountantLogin } from './pages/accountant/AccountantPortal';
import VendorBillsPage    from './pages/vendor/VendorBillsPage';
import VendorRequestsPage from './pages/vendor/VendorRequestsPage';
import VendorProfilePage  from './pages/vendor/VendorProfilePage';
import VendorContractsPage from './pages/vendor/VendorContractsPage';
import VendorLayout       from './pages/vendor/VendorLayout';
import ProcessingPage     from './pages/processing/ProcessingPage';

// 通用簽收頁面（LINE LIFF / Web，不需登入）
import UniversalSignPage from './pages/sign/UniversalSignPage';

// 首頁：沒有「首頁」權限的角色（例：公關部只開零用金）→ 直接帶到第一個能用的功能
function HomeGate() {
  const { hasModule, myModules } = useAuth();
  if (myModules && !hasModule('dashboard')) {
    if (hasModule('petty_cash')) return <Navigate to="/petty-cash" replace />;
  }
  return <DashboardPage />;
}

function PrivateRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', color: '#718096', fontFamily: 'system-ui' }}>
      載入中...
    </div>
  );
  if (!user) return <Navigate to="/login" replace />;
  return <Layout>{children}</Layout>;
}

// 廠商 Private Route
function VendorPrivateRoute({ children }) {
  const { vendor, loading } = useVendorAuth();
  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', color: '#718096', fontFamily: 'system-ui' }}>
      載入中...
    </div>
  );
  if (!vendor) return <Navigate to="/vendor/login" replace />;
  return <VendorLayout>{children}</VendorLayout>;
}

function AppRoutes() {
  const { user }   = useAuth();
  const { vendor } = useVendorAuth();

  return (
    <Routes>
      {/* 登入（不需 Layout） */}
      <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <LoginPage />} />

      {/* SSO 統一入口：/sso?app_number=XXXXX */}
      <Route path="/sso" element={<SsoPage />} />

      {/* 通用簽收（不需登入，不需 Layout） */}
      <Route path="/sign" element={<UniversalSignPage />} />

      {/* LIFF：特約廠商綁定（不需登入，不需 Layout） */}
      <Route path="/liff/appointed-unit-bind" element={<AppointedUnitBindLiff />} />

      {/* 門市交接表填寫頁（QR 掃描，不需登入） */}
      <Route path="/handover/:id" element={<div style={{ padding: 40, textAlign: 'center' }}>這個交接表連結已停用，請改用 App「樂活人員 → 營運工具 → 門市交接」。</div>} />

      {/* 分數兌換 — 員工自助頁（手機/LINE，不需登入，?app_number=） */}
      <Route path="/points" element={<PointRedeemPage />} />
      {/* 人員查規範（不需登入，用 APP 編號確認身分） */}
      <Route path="/rules" element={<RulesPage />} />
      <Route path="/rules/review" element={<RegReviewPage />} />   {/* 推播連結審核（票券，不需登入）2026-11-09 */}

      {/* 主應用（需登入，套 Layout） */}
      <Route path="/dashboard" element={<PrivateRoute><HomeGate /></PrivateRoute>} />
      <Route path="/personnel" element={<PrivateRoute><PersonnelPage /></PrivateRoute>} />
      <Route path="/billing-dept-summary" element={<PrivateRoute><BillingDeptSummaryPage /></PrivateRoute>} />
      <Route path="/billing"        element={<PrivateRoute><BillingPage /></PrivateRoute>} />
      <Route path="/billing-ad"     element={<PrivateRoute><BillingAdPage /></PrivateRoute>} />
      <Route path="/billing-v2"     element={<PrivateRoute><BillingV2Page /></PrivateRoute>} />
      <Route path="/billing-report" element={<PrivateRoute><BillingReportPage /></PrivateRoute>} />
      <Route path="/monthly-report" element={<PrivateRoute><MonthlyReportPage /></PrivateRoute>} />
      <Route path="/store-profile" element={<PrivateRoute><StoreProfilePage /></PrivateRoute>} />
      <Route path="/closing" element={<PrivateRoute><ClosingAdminPage /></PrivateRoute>} />
      <Route path="/checks"         element={<PrivateRoute><ChecksPage /></PrivateRoute>} />
      <Route path="/recruitment"    element={<PrivateRoute><RecruitmentPage /></PrivateRoute>} />
      <Route path="/sales-events"   element={<PrivateRoute><SalesEventsPage /></PrivateRoute>} />
      <Route path="/recurring-expenses" element={<PrivateRoute><RecurringExpensesPage /></PrivateRoute>} />
      <Route path="/company-profile"    element={<PrivateRoute><CompanyProfilePage /></PrivateRoute>} />
      <Route path="/system-updates"     element={<PrivateRoute><SystemUpdatesPage /></PrivateRoute>} />
      <Route path="/contracts"          element={<PrivateRoute><ContractsPage /></PrivateRoute>} />
      <Route path="/quests"             element={<PrivateRoute><QuestsPage /></PrivateRoute>} />
      <Route path="/appointed-units"    element={<PrivateRoute><AppointedUnitsPage /></PrivateRoute>} />
      <Route path="/point-redemption"   element={<PrivateRoute><PointRedeemAdminPage /></PrivateRoute>} />
      <Route path="/processes"          element={<PrivateRoute><ProcessesHubPage /></PrivateRoute>} />
      <Route path="/processes/handover" element={<PrivateRoute><HandoverListPage /></PrivateRoute>} />
      <Route path="/hr-tool"            element={<PrivateRoute><HrToolPage /></PrivateRoute>} />
      <Route path="/payroll"            element={<PrivateRoute><PayrollPage /></PrivateRoute>} />
      <Route path="/report-ai"          element={<PrivateRoute><ReportAiPage /></PrivateRoute>} />
      <Route path="/live-report-settings" element={<PrivateRoute><LiveReportSettingsPage /></PrivateRoute>} />
      <Route path="/regulations"        element={<PrivateRoute><RegulationsPage /></PrivateRoute>} />
      <Route path="/vendor-manage"      element={<PrivateRoute><VendorManagePage /></PrivateRoute>} />
      <Route path="/ledger-subjects"    element={<PrivateRoute><LedgerSubjectsPage /></PrivateRoute>} />
      <Route path="/petty-cash"         element={<PrivateRoute><PettyCashPage /></PrivateRoute>} />
      <Route path="/bank-ledger"        element={<PrivateRoute><BankLedgerPage /></PrivateRoute>} />
      <Route path="/cash-deposit"       element={<PrivateRoute><CashDepositReviewPage /></PrivateRoute>} />
      <Route path="/basic-data"         element={<PrivateRoute><BasicDataPage /></PrivateRoute>} />
      <Route path="/scheduled-notify"   element={<PrivateRoute><ScheduledNotifyPage /></PrivateRoute>} />
      <Route path="/erp-item-schedule"  element={<PrivateRoute><ErpItemSchedulePage /></PrivateRoute>} />
      <Route path="/system/permissions" element={<PrivateRoute><PermissionsPage /></PrivateRoute>} />

      {/* 廠商後台（獨立 JWT，獨立 Layout） */}
      {/* 加工中心開帳：獨立入口（加工中心帳號／營運部帳號都可），不套 Layout */}
      <Route path="/processing" element={<ProcessingPage />} />
      <Route path="/processing/login" element={<ProcessingPage />} />
      <Route path="/vendor/login"    element={vendor ? <Navigate to="/vendor/requests" replace /> : <VendorLoginPage />} />
      <Route path="/vendor/bills"    element={<VendorPrivateRoute><VendorBillsPage /></VendorPrivateRoute>} />
      <Route path="/vendor/requests" element={<VendorPrivateRoute><VendorRequestsPage /></VendorPrivateRoute>} />
      <Route path="/vendor/profile"  element={<VendorPrivateRoute><VendorProfilePage /></VendorPrivateRoute>} />
      <Route path="/vendor/contracts" element={<VendorPrivateRoute><VendorContractsPage /></VendorPrivateRoute>} />
      <Route path="/vendor"          element={<Navigate to="/vendor/login" replace />} />
      {/* 會計師入口（獨立 JWT；鎖定的工資清冊＋勞保 e化網檔，2026-12-11） */}
      <Route path="/accountant/login" element={<AccountantLogin />} />
      <Route path="/accountant" element={<AccountantPortal />} />

      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <VendorAuthProvider>
          <AppRoutes />
        </VendorAuthProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
