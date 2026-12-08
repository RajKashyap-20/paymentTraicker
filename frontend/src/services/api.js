import axios from "axios";

const configuredApiUrl = import.meta.env.VITE_API_URL;
const api = axios.create({
  baseURL: configuredApiUrl || (import.meta.env.DEV ? "http://localhost:5000/api" : "")
});
api.interceptors.request.use((config) => {
  if (import.meta.env.PROD && !configuredApiUrl) {
    throw new Error("Production API URL is missing. Set VITE_API_URL to your backend URL ending in /api, then rebuild the web app.");
  }
  const token = localStorage.getItem("spendsense_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
api.interceptors.response.use((response) => response, (error) => {
  if (error.response?.status === 401) {
    localStorage.removeItem("spendsense_token");
  }
  return Promise.reject(error);
});
export default api;
