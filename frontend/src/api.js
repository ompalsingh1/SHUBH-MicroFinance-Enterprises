
import axios from "axios";


const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
});


function clearExpiredSession() {
  localStorage.removeItem("lms_token");
  localStorage.removeItem("lms_user");

  // Notify App.jsx to clear its in-memory user state.
  window.dispatchEvent(new Event("session-expired"));
}

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("lms_token");

  if (token) {
    try {
      const payload = JSON.parse(atob(token.split(".")[1]));
      const expiryTime = payload.exp * 1000;

      if (!payload.exp || Date.now() >= expiryTime) {
        clearExpiredSession();
        return Promise.reject(
          new axios.CanceledError("Session expired"),
        );
      }

      config.headers.Authorization = `Bearer ${token}`;
    } catch (error) {
      if (axios.isCancel(error)) throw error;

      clearExpiredSession();
      return Promise.reject(
        new axios.CanceledError("Invalid session"),
      );
    }
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      clearExpiredSession();
    }

    return Promise.reject(error);
  },
);

export default api;
