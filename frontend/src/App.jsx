import { createContext, useContext, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { api, session } from './lib/api.js';
import { ToastProvider, Status } from './components/ui.jsx';
import Layout, { NAV } from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Billing from './pages/Billing.jsx';
import Invoices from './pages/Invoices.jsx';
import Products from './pages/Products.jsx';
import Inventory from './pages/Inventory.jsx';
import Customers from './pages/Customers.jsx';
import Reports from './pages/Reports.jsx';
import UsersPage from './pages/Users.jsx';
import SettingsPage from './pages/Settings.jsx';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

const PAGES = {
  '/': Dashboard, '/billing': Billing, '/invoices': Invoices, '/products': Products, '/inventory': Inventory,
  '/customers': Customers, '/reports': Reports, '/users': UsersPage, '/settings': SettingsPage,
};

export default function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(!!session.token);
  const [error, setError] = useState('');

  useEffect(() => {
    if (session.token) api.get('/auth/me').then(setUser).catch((e) => setError(e.message)).finally(() => setChecking(false));
  }, []);

  const auth = {
    user,
    canManage: user?.role === 'admin' || user?.role === 'manager',
    async login(username, password) {
      const data = await api.post('/auth/login', { username, password });
      session.token = data.token;
      setError('');
      setUser(data.user);
    },
    logout() {
      session.token = null;
      sessionStorage.clear();
      setUser(null);
    },
  };

  if (checking) return <Status loading />;
  if (error && session.token) return <div className="p-6"><Status error={error} onRetry={() => window.location.reload()} /></div>;

  return (
    <AuthContext.Provider value={auth}>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
            <Route element={user ? <Layout /> : <Navigate to="/login" replace />}>
              {NAV.filter((n) => !n.roles || n.roles.includes(user?.role)).map(({ to }) => {
                const Page = PAGES[to];
                return <Route key={to} path={to} element={<Page />} />;
              })}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </AuthContext.Provider>
  );
}
