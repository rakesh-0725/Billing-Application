import { useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { api } from '../lib/api.js';
import { useLoad, useToast, Status, PageHeader, Table, FormModal } from '../components/ui.jsx';

export default function Users() {
  const toast = useToast();
  const list = useLoad(() => api.get('/users'), []);
  const [editing, setEditing] = useState(null);

  async function save(v) {
    const body = { ...v, active: Number(v.active) };
    if (editing.id) await api.put(`/users/${editing.id}`, body);
    else await api.post('/users', body);
    toast.success('User saved');
    list.reload();
  }

  return (
    <>
      <PageHeader title="Users"><button className="btn-primary" onClick={() => setEditing({ role: 'cashier', active: 1 })}><Plus size={16} />Add user</button></PageHeader>
      <Status loading={list.loading && !list.data} error={list.error} onRetry={list.reload} />
      {list.data && <Table rows={list.data} columns={[
        { label: 'Name', render: (u) => u.name },
        { label: 'Username', render: (u) => u.username },
        { label: 'Role', render: (u) => <span className="capitalize">{u.role}</span> },
        { label: 'Status', render: (u) => <span className={u.active ? 'text-teal-700' : 'text-rose-600'}>{u.active ? 'Active' : 'Disabled'}</span> },
        { label: 'Actions', right: true, render: (u) => <button className="icon-btn" aria-label={`Edit ${u.name}`} onClick={() => setEditing(u)}><Pencil size={16} /></button> },
      ]} />}
      {editing && (
        <FormModal title={editing.id ? 'Edit user' : 'Add user'} initial={{ ...editing, password: '' }} onSubmit={save} onClose={() => setEditing(null)}
          fields={[
            { name: 'name', label: 'Full name', required: true },
            { name: 'username', label: 'Username', required: true, autoComplete: 'off' },
            { name: 'role', label: 'Role', options: ['admin', 'manager', 'cashier'].map((r) => ({ value: r, label: r })) },
            { name: 'active', label: 'Status', options: [{ value: 1, label: 'Active' }, { value: 0, label: 'Disabled' }] },
            { name: 'password', label: editing.id ? 'New password (blank keeps current)' : 'Password', type: 'password', minLength: 8, required: !editing.id, full: true, autoComplete: 'new-password' },
          ]} />
      )}
    </>
  );
}
