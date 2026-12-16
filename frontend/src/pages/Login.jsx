import { useState } from 'react';
import { useAuth } from '../App.jsx';

export default function Login() {
  const { login } = useAuth();
  const [form, setForm] = useState({ username: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(form.username, form.password);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-900 p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-8 shadow-2xl">
        <div>
          <h1 className="text-2xl font-bold">Store<span className="text-teal-600">Bill</span></h1>
          <p className="text-sm text-slate-500">Sign in to start billing</p>
        </div>
        {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
        {['username', 'password'].map((f) => (
          <label key={f} className="block text-sm font-medium capitalize">{f}
            <input className="input mt-1" name={f} type={f === 'password' ? 'password' : 'text'} required autoFocus={f === 'username'}
              autoComplete={f === 'password' ? 'current-password' : 'username'}
              value={form[f]} onChange={(e) => setForm({ ...form, [f]: e.target.value })} />
          </label>
        ))}
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  );
}
