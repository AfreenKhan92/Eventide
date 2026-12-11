const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:4000/api').replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'NETWORK_ERROR', details = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request(path, { method = 'GET', body, token, idempotencyKey, signal } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new ApiError('Cannot reach the Eventide API. Is the backend running?', {
      code: 'NETWORK_ERROR',
    });
  }

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    // Only an authenticated request can lose its session. A failed login is a
    // credential error, not an expired session.
    if (response.status === 401 && token) {
      window.dispatchEvent(new CustomEvent('eventide:unauthorized'));
    }
    throw new ApiError(data?.message || `Request failed with status ${response.status}.`, {
      status: response.status,
      code: data?.code || 'REQUEST_FAILED',
      details: data?.details || null,
    });
  }

  return data;
}

function queryString(params) {
  const search = new URLSearchParams();
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    search.set(key, String(value));
  });
  const text = search.toString();
  return text ? `?${text}` : '';
}

export const api = {
  auth: {
    register: (payload) => request('/auth/register', { method: 'POST', body: payload }),
    login: (payload) => request('/auth/login', { method: 'POST', body: payload }),
    me: (token) => request('/auth/me', { token }),
  },
  events: {
    list: (token, signal) => request('/events', { token, signal }),
    search: (params, token, signal) =>
      request(`/events/search${queryString(params)}`, { token, signal }),
    adminStats: (token, signal) => request('/events/admin/stats', { token, signal }),
    create: (payload, token) => request('/events', { method: 'POST', body: payload, token }),
    update: (id, payload, token) =>
      request(`/events/${id}`, { method: 'PUT', body: payload, token }),
    remove: (id, token) => request(`/events/${id}`, { method: 'DELETE', token }),
    addSeats: (id, seats, token) =>
      request(`/events/${id}/add-seats`, { method: 'POST', body: { seats }, token }),
    book: (id, tickets, token, idempotencyKey) =>
      request(`/events/${id}/book`, {
        method: 'POST',
        body: { tickets },
        token,
        idempotencyKey,
      }),
  },
  bookings: {
    mine: (token, signal) => request('/bookings/me', { token, signal }),
    cancel: (id, token) => request(`/bookings/${id}/cancel`, { method: 'POST', token }),
  },
};

export function errorMessage(error) {
  if (error instanceof ApiError) {
    if (error.details?.length) {
      return error.details.map((detail) => detail.message).join(' ');
    }
    return error.message;
  }
  return error?.message || 'Something went wrong. Please try again.';
}
