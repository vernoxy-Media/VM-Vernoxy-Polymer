import { useState } from 'react';
import { BrowserRouter, Navigate, useLocation, useNavigate } from 'react-router';
import { redirectLegacyHashUrl, screenPath } from './lib/navigation';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider } from './context/AuthContext';
import { ErpProvider } from './context/ErpContext';
import { AppShell } from './components/layout/AppShell';
import { AppLoader } from './components/layout/AppLoader';
import { ActiveTab } from './components/layout/Sidebar';
import { LoginPage } from './components/auth/LoginPage';
import { useAuth } from './context/AuthContext';
import { DashboardView } from './features/dashboard/DashboardView';
import { RawMaterialListView } from './features/raw-materials/RawMaterialListView';
import { GradeListView } from './features/grades/GradeListView';
import { RecipeListView } from './features/grade-recipes/RecipeListView';
import { RecipeCalculatorView } from './features/recipe-calculator/RecipeCalculatorView';
import { UnitsMasterView } from './features/masters/UnitsMasterView';
import { RawMaterialCategoriesView } from './features/masters/RawMaterialCategoriesView';
import { GradeCategoriesView } from './features/masters/GradeCategoriesView';
import { WasteReasonsView } from './features/masters/WasteReasonsView';
import { AuditTrailView } from './features/audit/AuditTrailView';
import { CustomerListView } from './features/customers/CustomerListView';
import { SupplierListView } from './features/suppliers/SupplierListView';
import { EnquiryListView } from './features/enquiries/EnquiryListView';
import { SalesOrderListView } from './features/sales-orders/SalesOrderListView';
import { BatchListView } from './features/batches/BatchListView';
import { MaterialIssueView } from './features/batches/MaterialIssueView';
import { GradeStockListView } from './features/grade-stock/GradeStockListView';
import { DispatchListView } from './features/dispatch/DispatchListView';
import { ReceiptListView } from './features/raw-materials/receipts/ReceiptListView';
import { MasterDataHubView } from './features/masters/MasterDataHubView';
import { UserManagementView } from './features/users/UserManagementView';
import { PermissionService } from './lib/permissions';
import { ShieldAlert } from 'lucide-react';

const VALID_TABS: ActiveTab[] = [
  'dashboard',
  'suppliers',
  'customers',
  'enquiries',
  'sales-orders',
  'batches',
  'material-issue',
  'grade-stock',
  'dispatches',
  'raw-materials',
  'rm-receipts',
  'grades',
  'grade-recipes',
  'recipe-calculator',
  'units',
  'rm-categories',
  'grade-categories',
  'waste-reasons',
  'audit-trail',
  'master-data',
  'users'
];

function MainApp() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // A URL is "/screen" or "/screen/record", for example /material-issue/batch-123
  const [, segment = '', recordSegment = ''] = pathname.split('/');
  const isKnownTab = VALID_TABS.includes(segment as ActiveTab);
  const activeTab: ActiveTab = isKnownTab ? (segment as ActiveTab) : 'dashboard';
  const routeRecord = decodeURIComponent(recordSegment);

  const [calculatorGradeId, setCalculatorGradeId] = useState<string | undefined>();
  const [recipeGradeId, setRecipeGradeId] = useState<string | undefined>();

  const handleSelectTab = (tab: ActiveTab) => {
    // re-selecting the open screen must not add a duplicate history entry
    navigate(screenPath(tab), { replace: pathname === screenPath(tab) });
  };

  const handleNavigateToCalculator = (gradeId?: string) => {
    setCalculatorGradeId(gradeId);
    handleSelectTab('recipe-calculator');
  };

  const handleNavigateToRecipe = (gradeId: string) => {
    setRecipeGradeId(gradeId);
    handleSelectTab('grade-recipes');
  };

  const { isAuthenticated, isLoading, currentUser } = useAuth();

  if (isLoading) {
    return <AppLoader />;
  }

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  // "/" and unknown addresses open the Dashboard
  if (!isKnownTab) {
    return <Navigate to={screenPath('dashboard')} replace />;
  }

  // Route guard: hiding a menu entry is not enough, the screen must also refuse to open from a typed URL
  if (!PermissionService.canAccessTab(currentUser.role, activeTab)) {
    return (
      <AppShell activeTab="dashboard" onSelectTab={handleSelectTab}>
        <div className="max-w-xl mx-auto mt-16 p-8 bg-white border border-slate-200 rounded-2xl shadow-xs text-center space-y-3">
          <ShieldAlert className="w-10 h-10 text-amber-500 mx-auto" />
          <h2 className="text-lg font-extrabold text-slate-900">Access restricted</h2>
          <p className="text-sm text-slate-600">
            Your role ({currentUser.role}) does not have access to this screen. Contact the Admin if you need it.
          </p>
          <button
            type="button"
            onClick={() => handleSelectTab('dashboard')}
            className="px-4 py-2 text-sm font-bold text-white bg-brand-700 hover:bg-brand-800 rounded-xl transition cursor-pointer"
          >
            Back to Dashboard
          </button>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell activeTab={activeTab} onSelectTab={handleSelectTab}>
      {activeTab === 'dashboard' && (
        <DashboardView onNavigate={handleSelectTab} />
      )}
      {activeTab === 'suppliers' && <SupplierListView />}
      {activeTab === 'customers' && <CustomerListView />}
      {activeTab === 'enquiries' && <EnquiryListView />}
      {activeTab === 'sales-orders' && <SalesOrderListView />}
      {activeTab === 'batches' && <BatchListView />}
      {activeTab === 'material-issue' && (
        <MaterialIssueView
          batchId={routeRecord}
          onSelectBatch={(id) => navigate(screenPath('material-issue', id))}
          onBack={() => handleSelectTab('batches')}
        />
      )}
      {activeTab === 'grade-stock' && <GradeStockListView />}
      {activeTab === 'dispatches' && <DispatchListView />}
      {activeTab === 'raw-materials' && <RawMaterialListView />}
      {activeTab === 'rm-receipts' && <ReceiptListView />}
      {activeTab === 'grades' && (
        <GradeListView onNavigateToRecipe={handleNavigateToRecipe} />
      )}
      {activeTab === 'grade-recipes' && (
        <RecipeListView
          onNavigateToCalculator={handleNavigateToCalculator}
          preselectedGradeId={recipeGradeId}
        />
      )}
      {activeTab === 'recipe-calculator' && (
        <RecipeCalculatorView
          initialGradeId={calculatorGradeId}
          onBack={() => handleSelectTab('grade-recipes')}
        />
      )}
      {activeTab === 'units' && <UnitsMasterView />}
      {activeTab === 'rm-categories' && <RawMaterialCategoriesView />}
      {activeTab === 'grade-categories' && <GradeCategoriesView />}
      {activeTab === 'waste-reasons' && <WasteReasonsView />}
      {activeTab === 'audit-trail' && <AuditTrailView />}
      {activeTab === 'master-data' && <MasterDataHubView />}
      {activeTab === 'users' && <UserManagementView />}
    </AppShell>
  );
}

export default function App() {
  // runs once, before BrowserRouter reads the URL
  useState(redirectLegacyHashUrl);

  return (
    <ToastProvider>
      <AuthProvider>
        <ErpProvider>
          <BrowserRouter>
            <MainApp />
          </BrowserRouter>
        </ErpProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
