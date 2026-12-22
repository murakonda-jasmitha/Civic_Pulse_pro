import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { authApi } from "../services/civicService";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem("civicpulse_user");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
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
      localStorage.removeItem("civicpulse_access");
      localStorage.removeItem("civicpulse_refresh");
      localStorage.removeItem("civicpulse_user");
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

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

  const logout = () => {
    localStorage.removeItem("civicpulse_access");
    localStorage.removeItem("civicpulse_refresh");
    localStorage.removeItem("civicpulse_user");
    setUser(null);
  };

  const updateUserState = (updated) => {
    setUser(updated);
    localStorage.setItem("civicpulse_user", JSON.stringify(updated));
  };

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
