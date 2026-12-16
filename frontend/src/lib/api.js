const BASE = import.meta.env.VITE_API_URL || '/api';

export const session = {
  get token() { return localStorage.getItem('token'); },
  set token(value) { value ? localStorage.setItem('token', value) : localStorage.removeItem('token'); },
};

async function request(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: {
        ...(body && { 'Content-Type': 'application/json' }),
        ...(session.token && { Authorization: `Bearer ${session.token}` }),
      },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error('Cannot reach the server. Check your connection and that the API is running.');
  }
  if (res.status === 401 && path !== '/auth/login') {
    session.token = null;
    window.location.assign('/login');
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return res;
}

export const api = {
  get: (path) => request(path).then((r) => r.json()),
  post: (path, body = {}) => request(path, { method: 'POST', body }).then((r) => r.json()),
  put: (path, body) => request(path, { method: 'PUT', body }).then((r) => r.json()),
  delete: (path) => request(path, { method: 'DELETE' }).then((r) => r.json()),
  async download(path, filename) {
    const blob = await (await request(path)).blob();
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  },
};

/** Builds "?a=1&b=2", skipping empty values. */
export const qs = (params) => {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null)).toString();
  return s ? `?${s}` : '';
};
