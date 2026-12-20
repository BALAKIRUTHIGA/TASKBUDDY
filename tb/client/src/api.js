import axios from 'axios';

const api = axios.create({ baseURL: '/api', timeout: 15000 });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('tb_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (error) => {
    const isAuthCall = error.config?.url?.startsWith('/auth/login') || error.config?.url?.startsWith('/auth/register');
    if (error.response?.status === 401 && !isAuthCall) {
      localStorage.removeItem('tb_token');
      window.dispatchEvent(new Event('tb:signed-out'));
    }
    return Promise.reject(error);
  }
);

/** Unwraps { success, data } */
export const get = async (url, params) => (await api.get(url, { params })).data.data;
export const post = async (url, body) => (await api.post(url, body)).data.data;
export const patch = async (url, body) => (await api.patch(url, body)).data.data;
export const del = async (url) => (await api.delete(url)).data.data;

/** Human-readable message for any failed request, including network problems. */
export function errorMessage(error) {
  if (error.response?.data?.error?.message) return error.response.data.error.message;
  if (error.code === 'ECONNABORTED') return 'The server took too long to respond. Try again';
  if (!error.response) return 'Cannot reach the server. Check your connection and try again';
  return 'Something went wrong. Try again';
}
export const fieldErrors = (error) => error.response?.data?.error?.details || {};
export default api;
