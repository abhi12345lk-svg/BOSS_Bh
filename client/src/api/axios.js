import axios from 'axios';

const api = axios.create({
  baseURL:
    import.meta.env.VITE_API_URL ||
    (import.meta.env.PROD ? '/api' : 'http://localhost:5000/api'),
  timeout: 28000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('workdesk_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const requestUrl = error.config?.url || '';
    const isAuthAttempt = requestUrl.includes('/auth/login') || requestUrl.includes('/auth/forgot-password');

    const status = error.response?.status;
    const message = String(error.response?.data?.message || '').toLowerCase();
    const isDeactivated = status === 403 && message.includes('inactive');

    if ((status === 401 || isDeactivated) && !isAuthAttempt) {
      localStorage.removeItem('workdesk_token');
      localStorage.removeItem('workdesk_user');
      if (window.location.pathname !== '/login') {
        window.location.assign('/login');
      }
    }
    return Promise.reject(error);
  }
);

export default api;
