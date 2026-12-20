import axios from "axios";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "https://api.kingcreativestudio.my.id/mager-outdoor/api",
  timeout: 15000,
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("mager_token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const isLoginPage = window.location.pathname.includes("/admin/login");
      if (!isLoginPage && window.location.pathname.startsWith("/admin")) {
        localStorage.removeItem("mager_token");
        localStorage.removeItem("mager_user");
        window.location.href = "/admin/login";
      }
    }
    return Promise.reject(error);
  }
);
