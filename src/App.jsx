import { Component } from 'react';
import AppLayout from './components/AppLayout';
import { Alert, Button, EmptyState, PageLoader, ToastProvider } from './components/ui';
import { AuthProvider, useAuth } from './lib/auth';
import { Router, Routes } from './lib/router';
import { isConfigured } from './lib/supabase';
import Login, { PendingActivation } from './pages/Login';
import Dashboard from './pages/Dashboard';
import OrdersList from './pages/orders/OrdersList';
import OrderForm from './pages/orders/OrderForm';
import OrderDetail from './pages/orders/OrderDetail';
import ProductionBoard from './pages/production/ProductionBoard';
import CustomersList from './pages/customers/CustomersList';
import CustomerProfile from './pages/customers/CustomerProfile';
import ContractorsList from './pages/contractors/ContractorsList';
import ContractorProfile from './pages/contractors/ContractorProfile';
import EmployeesList from './pages/employees/EmployeesList';
import EmployeeProfile from './pages/employees/EmployeeProfile';
import FabricList from './pages/inventory/FabricList';
import FabricDetail from './pages/inventory/FabricDetail';
import FinanceHome from './pages/finance/FinanceHome';
import Reports from './pages/reports/Reports';
import SetupHome from './pages/setup/SetupHome';
import UserGuide from './pages/guide/UserGuide';

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="mx-auto max-w-lg p-8">
          <Alert tone="error" title="Something went wrong on this screen">
            <p>{String(this.state.error.message || this.state.error)}</p>
            <Button className="mt-3" onClick={() => window.location.reload()}>Reload</Button>
          </Alert>
        </div>
      );
    }
    return this.props.children;
  }
}

function Forbidden() {
  return <EmptyState title="You do not have access to this section">Ask the owner to give your role access.</EmptyState>;
}

function AuthedApp() {
  const auth = useAuth();
  if (auth.loading) return <PageLoader label="Signing in…" />;
  if (!auth.session) return <Login />;
  if (!auth.profile?.is_active) return <PendingActivation />;
  const gate = (perm, el) => (perm === true || auth.can(perm) ? el : <Forbidden />);

  const routes = [
    { path: '/', render: () => <Dashboard /> },
    { path: '/guide', render: () => <UserGuide /> },
    { path: '/orders', render: () => <OrdersList /> },
    { path: '/orders/new', render: () => gate('orders.create', <OrderForm />) },
    { path: '/orders/:id/edit', render: ({ id }) => gate('orders.create', <OrderForm orderId={id} />) },
    { path: '/orders/:id', render: ({ id }) => <OrderDetail key={id} orderId={id} /> },
    { path: '/production', render: () => <ProductionBoard /> },
    { path: '/customers', render: () => <CustomersList /> },
    { path: '/customers/:id', render: ({ id }) => <CustomerProfile key={id} customerId={id} /> },
    { path: '/contractors', render: () => <ContractorsList /> },
    { path: '/contractors/:id', render: ({ id }) => <ContractorProfile key={id} contractorId={id} /> },
    { path: '/employees', render: () => <EmployeesList /> },
    { path: '/employees/:id', render: ({ id }) => <EmployeeProfile key={id} employeeId={id} /> },
    { path: '/inventory', render: () => <FabricList /> },
    { path: '/inventory/:id', render: ({ id }) => <FabricDetail key={id} fabricId={id} /> },
    { path: '/finance', render: () => gate('finance.view', <FinanceHome />) },
    { path: '/reports', render: () => gate('reports.view', <Reports />) },
    { path: '/setup', render: () => (auth.can('setup.manage') || auth.isOwner ? <SetupHome /> : <Forbidden />) },
  ];

  return (
    <AppLayout>
      <ErrorBoundary>
        <Routes routes={routes} fallback={<EmptyState title="Page not found" />} />
      </ErrorBoundary>
    </AppLayout>
  );
}

function NotConfigured() {
  return (
    <div className="mx-auto max-w-xl p-8">
      <Alert tone="warning" title="Supabase is not configured">
        Create <code>.env.local</code> with <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> (see README), then restart.
      </Alert>
    </div>
  );
}

export default function App() {
  if (!isConfigured) return <NotConfigured />;
  return (
    <Router>
      <ToastProvider>
        <AuthProvider>
          <AuthedApp />
        </AuthProvider>
      </ToastProvider>
    </Router>
  );
}
