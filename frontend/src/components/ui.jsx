import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, AlertCircle, Loader2, X } from 'lucide-react';

const ToastContext = createContext(null);
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((type, message) => {
    const id = Math.random();
    setItems((list) => [...list, { id, type, message }]);
    setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), 4500);
  }, []);
  const [toast] = useState(() => ({ success: (m) => push('success', m), error: (m) => push('error', m) }));
  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="fixed right-4 top-4 z-[60] w-80 max-w-[90vw] space-y-2" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`flex gap-2 rounded-lg border bg-white p-3 text-sm shadow-lg ${t.type === 'error' ? 'border-rose-300 text-rose-700' : 'border-teal-300 text-teal-800'}`}>
            {t.type === 'error' ? <AlertCircle size={18} className="shrink-0" /> : <CheckCircle2 size={18} className="shrink-0" />}
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/** Loads data and tracks loading/error state. Stale responses are ignored. */
export function useLoad(loader, deps) {
  const [state, setState] = useState({ data: null, loading: true, error: '' });
  const latest = useRef(0);
  const reload = useCallback(async () => {
    const run = ++latest.current;
    setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const data = await loader();
      if (run === latest.current) setState({ data, loading: false, error: '' });
    } catch (err) {
      if (run === latest.current) setState({ data: null, loading: false, error: err.message });
    }
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { reload(); }, [reload]);
  return { ...state, reload };
}

export function Status({ loading, error, onRetry }) {
  if (error) {
    return (
      <div className="card flex items-center justify-between gap-3 border-rose-200 text-sm text-rose-700">
        {error}{onRetry && <button className="btn-secondary" onClick={onRetry}>Retry</button>}
      </div>
    );
  }
  if (loading) return <div className="flex justify-center py-10 text-teal-700"><Loader2 className="animate-spin" aria-label="Loading" /></div>;
  return null;
}

export const PageHeader = ({ title, children }) => (
  <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
    <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
    <div className="flex flex-wrap gap-2">{children}</div>
  </div>
);

export function Table({ columns, rows, empty = 'Nothing to show yet', rowKey = (r) => r.id }) {
  return (
    <div className="card overflow-x-auto p-0">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
          <tr>{columns.map((c) => <th key={c.label} className={`whitespace-nowrap px-4 py-3 ${c.right ? 'text-right' : ''}`}>{c.label}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row) => (
            <tr key={rowKey(row)} className="hover:bg-slate-50">
              {columns.map((c) => <td key={c.label} className={`px-4 py-2.5 ${c.right ? 'text-right tabular-nums' : ''}`}>{c.render(row)}</td>)}
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={columns.length} className="px-4 py-10 text-center text-slate-400">{empty}</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

export function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4">
      <div role="dialog" aria-modal="true" aria-label={title} className={`my-6 w-full rounded-xl bg-white shadow-xl ${wide ? 'max-w-3xl' : 'max-w-lg'}`}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <h2 className="font-semibold">{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

/** Small form built from field definitions; used by the add/edit dialogs. */
export function FormModal({ title, fields, initial, onSubmit, onClose }) {
  const toast = useToast();
  const [values, setValues] = useState(initial);
  const [busy, setBusy] = useState(false);
  const set = (name, value) => setValues((v) => ({ ...v, [name]: value }));
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await onSubmit(values);
      onClose();
    } catch (err) {
      toast.error(err.message);
      setBusy(false);
    }
  }
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit} className="grid grid-cols-2 gap-3">
        {fields.map(({ name, label, options, full, extra, ...props }) => (
          <label key={name} className={`text-sm font-medium ${full ? 'col-span-2' : 'col-span-2 sm:col-span-1'}`}>
            <span className="mb-1 block">{label}</span>
            <div className="flex gap-2">
              {options ? (
                <select className="input" value={values[name] ?? ''} onChange={(e) => set(name, e.target.value)} {...props}>
                  {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              ) : (
                <input className="input" value={values[name] ?? ''} onChange={(e) => set(name, e.target.value)} {...props} />
              )}
              {extra?.(set)}
            </div>
          </label>
        ))}
        <div className="col-span-2 mt-2 flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  );
}

/** Renders content outside the app so that only it appears on paper. */
export function PrintPortal({ pageSize, onDone, children }) {
  useEffect(() => {
    const t = setTimeout(() => { window.print(); onDone(); }, 100);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return createPortal(
    <div className="print-only"><style>{`@page { size: ${pageSize}; margin: ${pageSize === 'A4' ? '12mm' : '3mm'}; }`}</style>{children}</div>,
    document.body,
  );
}
