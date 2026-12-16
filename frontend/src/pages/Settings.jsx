import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { useLoad, useToast, Status, PageHeader } from '../components/ui.jsx';
import { useAuth } from '../App.jsx';

const STORE = [['store_name', 'Store name'], ['address', 'Address'], ['phone', 'Phone'], ['gstin', 'GSTIN'], ['footer', 'Invoice footer']];
const PASSWORD = [['currentPassword', 'Current password'], ['newPassword', 'New password (8+ characters)']];

export default function Settings() {
  const { user } = useAuth();
  const toast = useToast();
  const settings = useLoad(() => api.get('/settings'), []);
  const [store, setStore] = useState(null);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  useEffect(() => { if (settings.data) setStore(settings.data); }, [settings.data]);

  const submit = (action, message) => async (e) => {
    e.preventDefault();
    try { await action(); toast.success(message); } catch (err) { toast.error(err.message); }
  };

  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid max-w-4xl gap-4 md:grid-cols-2">
        {user.role === 'admin' && (
          <form className="card space-y-3" onSubmit={submit(() => api.put('/settings', store), 'Store details saved')}>
            <h2 className="font-semibold">Store details (printed on invoices)</h2>
            <Status loading={!store && settings.loading} error={settings.error} onRetry={settings.reload} />
            {store && STORE.map(([k, label]) => (
              <label key={k} className="block text-sm font-medium">{label}
                <input className="input mt-1" value={store[k]} required={k === 'store_name'} onChange={(e) => setStore({ ...store, [k]: e.target.value })} />
              </label>
            ))}
            <button className="btn-primary" disabled={!store}>Save store details</button>
          </form>
        )}
        <form className="card h-fit space-y-3" onSubmit={submit(async () => { await api.put('/auth/password', pw); setPw({ currentPassword: '', newPassword: '' }); }, 'Password changed')}>
          <h2 className="font-semibold">Change my password</h2>
          {PASSWORD.map(([k, label]) => (
            <label key={k} className="block text-sm font-medium">{label}
              <input className="input mt-1" type="password" required minLength={k === 'newPassword' ? 8 : 1} value={pw[k]} onChange={(e) => setPw({ ...pw, [k]: e.target.value })} />
            </label>
          ))}
          <button className="btn-primary">Change password</button>
        </form>
      </div>
    </>
  );
}
