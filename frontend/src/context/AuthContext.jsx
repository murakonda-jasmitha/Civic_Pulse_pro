import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { SESSION_EXPIRED_EVENT } from "../services/api";
import { authApi } from "../services/civicService";
import { useToast } from "./ToastContext";

const AuthContext = createContext(null);

function readStoredUser() {
  try {
    const saved = localStorage.getItem("civicpulse_user");
    return saved ? JSON.parse(saved) : null;
  } catch {
    return null;
  }
}

function clearAuthStorage() {
  localStorage.removeItem("civicpulse_access");
  localStorage.removeItem("civicpulse_refresh");
  localStorage.removeItem("civicpulse_user");
}

export function AuthProvider({ children }) {
  const toast = useToast();
  const [user, setUser] = useState(readStoredUser);
  const [loading, setLoading] = useState(Boolean(localStorage.getItem("civicpulse_access")));

  const refreshProfile = useCallback(async () => {
    const token = localStorage.getItem("civicpulse_access");
    if (!token) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const profile = await authApi.getProfile();
      setUser(profile);
      localStorage.setItem("civicpulse_user", JSON.stringify(profile));
      return profile;
    } catch {
      clearAuthStorage();
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  useEffect(() => {
    const handleSessionExpired = () => {
      setUser(null);
      setLoading(false);
      toast.warning("Your session expired. Sign in again to continue.", "Session ended");
    };

    const handleStorageSync = (event) => {
      if (event.key === "civicpulse_access" || event.key === "civicpulse_user") {
        const token = localStorage.getItem("civicpulse_access");
        if (!token) {
          setUser(null);
        } else {
          setUser(readStoredUser());
        }
      }
    };

    window.addEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired);
    window.addEventListener("storage", handleStorageSync);
    return () => {
      window.removeEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired);
      window.removeEventListener("storage", handleStorageSync);
    };
  }, [toast]);

  const login = async (credentials) => {
    const data = await authApi.login(credentials);
    localStorage.setItem("civicpulse_access", data.access);
    localStorage.setItem("civicpulse_refresh", data.refresh);
    localStorage.setItem("civicpulse_user", JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  };

  const register = async (payload) => {
    const data = await authApi.register(payload);
    localStorage.setItem("civicpulse_access", data.access);
    localStorage.setItem("civicpulse_refresh", data.refresh);
    localStorage.setItem("civicpulse_user", JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  };

  const logout = useCallback(() => {
    clearAuthStorage();
    setUser(null);
  }, []);

  const updateUserState = useCallback((updated) => {
    setUser(updated);
    localStorage.setItem("civicpulse_user", JSON.stringify(updated));
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        login,
        register,
        logout,
        refreshProfile,
        updateUserState,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
