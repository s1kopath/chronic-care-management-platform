import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
} from "react";
import { api } from "../lib/api";

interface User {
  id: string;
  email: string;
  name: string;
  role: string;
  practice?: {
    id: string;
    name: string;
  };
  mfaEnabled: boolean;
  lastLogin?: string;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string, mfaToken?: string) => Promise<void>;
  logout: () => void;
  setupMfa: (
    password: string
  ) => Promise<{ secret: string; qrCode: string; manualEntryKey: string }>;
  enableMfa: (secret: string, token: string) => Promise<void>;
  disableMfa: (password: string, token: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token) {
      api.defaults.headers.common["Authorization"] = `Bearer ${token}`;
      fetchUser();
    } else {
      setLoading(false);
    }
  }, []);

  const fetchUser = async () => {
    try {
      const response = await api.get("/auth/me");
      setUser(response.data);
    } catch (error) {
      console.error("Failed to fetch user:", error);
      localStorage.removeItem("token");
      delete api.defaults.headers.common["Authorization"];
    } finally {
      setLoading(false);
    }
  };

  const login = async (email: string, password: string, mfaToken?: string) => {
    try {
      const response = await api.post("/auth/login", {
        email,
        password,
        mfaToken,
      });

      if (response.data.requiresMfa) {
        throw new Error("MFA_REQUIRED");
      }

      const { token, user: userData } = response.data;
      localStorage.setItem("token", token);
      api.defaults.headers.common["Authorization"] = `Bearer ${token}`;
      setUser(userData);
    } catch (error: any) {
      if (error.message === "MFA_REQUIRED") {
        throw error;
      }
      throw new Error(error.response?.data?.error || "Login failed");
    }
  };

  const logout = async () => {
    try {
      await api.post("/auth/logout");
    } catch (error) {
      console.error("Logout error:", error);
    } finally {
      localStorage.removeItem("token");
      delete api.defaults.headers.common["Authorization"];
      setUser(null);
    }
  };

  const setupMfa = async (password: string) => {
    const response = await api.post("/auth/setup-mfa", { password });
    return response.data;
  };

  const enableMfa = async (secret: string, token: string) => {
    await api.post("/auth/enable-mfa", { secret, token });
    if (user) {
      setUser({ ...user, mfaEnabled: true });
    }
  };

  const disableMfa = async (password: string, token: string) => {
    await api.post("/auth/disable-mfa", { password, token });
    if (user) {
      setUser({ ...user, mfaEnabled: false });
    }
  };

  const value = {
    user,
    loading,
    login,
    logout,
    setupMfa,
    enableMfa,
    disableMfa,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
