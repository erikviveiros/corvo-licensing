import axios from "axios";

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000/api",
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        await api.post("/auth/refresh");
        return api(originalRequest);
      } catch {
        if (typeof window !== "undefined") {
          localStorage.removeItem("auth-storage");
          window.location.href = "/login";
        }
      }
    }

    return Promise.reject(error);
  }
);

export const authApi = {
  register: (data: { email: string; password: string; name?: string }) =>
    api.post("/auth/register", data),

  login: (data: { email: string; password: string }) =>
    api.post("/auth/login", data),

  refresh: () => api.post("/auth/refresh"),

  logout: () => api.post("/auth/logout"),

  me: () => api.get("/auth/me"),

  changePassword: (data: { currentPassword: string; newPassword: string }) =>
    api.post("/auth/change-password", data),

  forgotPassword: (email: string) => api.post("/auth/forgot-password", { email }),

  resetPassword: (token: string, password: string) =>
    api.post("/auth/reset-password", { token, password }),
};

export const licenseApi = {
  validate: (licenseKey: string, deviceId?: string) =>
    api.post("/licenses/validate", { licenseKey, deviceId }),

  getMyLicenses: () => api.get("/licenses/my-licenses"),

  getLicense: (key: string) => api.get(`/licenses/${key}`),

  createLicense: (email: string, planSlug: string) =>
    api.post("/licenses/create", { email, planSlug }),

  revoke: (key: string, reason?: string) =>
    api.delete(`/licenses/${key}/revoke`, { data: { reason } }),

  extend: (key: string, additionalDays: number) =>
    api.post(`/licenses/${key}/extend`, { additionalDays }),

  list: (params?: { page?: number; limit?: number; status?: string; planSlug?: string }) =>
    api.get("/licenses", { params }),
};

export const planApi = {
  list: () => api.get("/plans"),
  getAll: () => api.get("/plans/admin"),
  get: (slug: string) => api.get(`/plans/${slug}`),
  create: (data: any) => api.post("/plans", data),
  update: (id: string, data: any) => api.patch(`/plans/${id}`, data),
  delete: (id: string) => api.delete(`/plans/${id}`),
};

export const userApi = {
  getProfile: () => api.get("/users/me"),
  updateProfile: (data: { name?: string; email?: string }) => api.patch("/users/me", data),
  changePassword: (data: { currentPassword: string; newPassword: string }) =>
    api.post("/users/change-password", data),
};

export default api;