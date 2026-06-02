import axios from 'axios';

const api = axios.create({
  baseURL: 'http://localhost:4000/api',
  timeout: 60000,
});

// Attach JWT on every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Auto-logout only on real JWT auth failures (not AI/OpenRouter errors)
api.interceptors.response.use(
  (res) => res,
  (err) => {
    const status = err.response?.status;
    const errMsg = err.response?.data?.error || '';
    // Only logout if it's a 401 from our own auth middleware
    const isAuthError = status === 401 &&
      (errMsg.includes('No token') || errMsg.includes('Invalid or expired token') || errMsg === '');
    if (isAuthError) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/auth';
    }
    return Promise.reject(err);
  }
);

// ── Auth ──────────────────────────────────────────────────────
export const authRegister = (data) => api.post('/auth/register', data);
export const authLogin    = (data) => api.post('/auth/login', data);

// ── PDF ───────────────────────────────────────────────────────
export const pdfUpload = (formData) =>
  api.post('/pdf/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
export const pdfList   = () => api.get('/pdf/list');
export const pdfDelete = (id) => api.delete(`/pdf/${id}`);

// ── AI ────────────────────────────────────────────────────────
const AI_TIMEOUT = 120000; // 2 minutes — free models can be slow
export const aiChat         = (data) => api.post('/ai/chat', data, { timeout: AI_TIMEOUT });
export const aiExplain      = (data) => api.post('/ai/explain', data, { timeout: AI_TIMEOUT });
export const aiQuiz         = (data) => api.post('/ai/quiz', data, { timeout: AI_TIMEOUT });
export const aiMoodPlan     = (data) => api.post('/ai/mood-plan', data, { timeout: AI_TIMEOUT });
export const aiRevisionPlan = (data) => api.post('/ai/revision-plan', data, { timeout: AI_TIMEOUT });

export default api;
