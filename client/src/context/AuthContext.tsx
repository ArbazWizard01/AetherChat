import React, { createContext, useState, useContext, useEffect, useCallback } from "react";
import axios from "axios";
import { API_BASE_URL } from "../config/api";

export interface UserProfile {
  id: string;
  username: string;
  email: string;
  avatarUrl?: string;
  bio?: string;
  githubUrl?: string | null;
  linkedinUrl?: string | null;
  websiteUrl?: string | null;
  instagramUrl?: string | null;
}

interface AuthContextType {
  token: string | null;
  user: UserProfile | null;
  loading: boolean;
  login: (token: string, user: UserProfile) => void;
  logout: () => void;
  updateUser: (updatedFields: Partial<UserProfile>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [token, setToken] = useState<string | null>(() => {
    const savedToken = localStorage.getItem("chat_token");
    if (savedToken) {
      axios.defaults.headers.common["Authorization"] = `Bearer ${savedToken}`;
    }
    return savedToken;
  });

  const [user, setUser] = useState<UserProfile | null>(() => {
    const savedUser = localStorage.getItem("chat_user");
    try {
      return savedUser ? JSON.parse(savedUser) : null;
    } catch {
      return null;
    }
  });

  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    if (token) {
      axios.defaults.headers.common["Authorization"] = `Bearer ${token}`;
    } else {
      delete axios.defaults.headers.common["Authorization"];
    }
  }, [token]);

  useEffect(() => {
    let active = true;
    const fetchFreshUserData = async () => {
      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const response = await axios.get(`${API_BASE_URL}/auth/me`);
        const freshUser = response.data?.user || response.data;

        if (active && freshUser) {
          setUser(freshUser);
          localStorage.setItem("chat_user", JSON.stringify(freshUser));
        }
      } catch (error) {
        if (active && axios.isAxiosError(error) && [401, 403].includes(error.response?.status ?? 0)) {
          localStorage.removeItem("chat_token");
          localStorage.removeItem("chat_user");
          setToken(null);
          setUser(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void fetchFreshUserData();
    return () => { active = false; };
  }, [token]);

  const login = (newToken: string, userProfile: UserProfile) => {
    localStorage.setItem("chat_token", newToken);
    localStorage.setItem("chat_user", JSON.stringify(userProfile));
    axios.defaults.headers.common["Authorization"] = `Bearer ${newToken}`;
    setLoading(true);
    setToken(newToken);
    setUser(userProfile);
  };

  const logout = useCallback(() => {
    localStorage.removeItem("chat_token");
    localStorage.removeItem("chat_user");
    localStorage.removeItem("activeConversationId");
    localStorage.removeItem("last_selected_chat");
    delete axios.defaults.headers.common["Authorization"];
    setToken(null);
    setUser(null);
  }, []);

  const updateUser = (updatedData: Partial<UserProfile>) => {
    setUser((prev) => {
      if (!prev) return null;
      const newProfile = { ...prev, ...updatedData };
      localStorage.setItem("chat_user", JSON.stringify(newProfile));
      return newProfile;
    });
  };

  return (
    <AuthContext.Provider
      value={{ token, user, loading, login, logout, updateUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error(
      "useAuth must be executed within an enclosed AuthProvider wrapper.",
    );
  }
  return context;
};
