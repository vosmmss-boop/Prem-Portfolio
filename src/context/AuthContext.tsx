import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { auth } from '../services/firebase';
import { signInWithEmailAndPassword, signOut as fbSignOut, User } from 'firebase/auth';

interface AuthContextType {
  user: User | { email: string; displayName: string } | null;
  isAdmin: boolean;
  login: (email: string, pass: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  authLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | { email: string; displayName: string } | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    // Purge any stored admin session in localStorage/sessionStorage so password is required every time
    try {
      localStorage.removeItem('dr_joshi_admin_session');
      sessionStorage.removeItem('dr_joshi_admin_session');
    } catch {
      // ignore
    }
    // Set initial user to null so login prompt is strictly required every visit
    setUser(null);
    setAuthLoading(false);
  }, []);

  const login = async (emailInput: string, pass: string): Promise<{ success: boolean; error?: string }> => {
    const email = emailInput.trim().toLowerCase();
    if (!auth) {
      return { success: false, error: 'Firebase Authentication is not configured.' };
    }

    try {
      const res = await signInWithEmailAndPassword(auth, email, pass);
      setUser(res.user);
      return { success: true };
    } catch {
      return { success: false, error: 'Sign-in failed. Check your email and password, then try again.' };
    }
  };

  const logout = async () => {
    try {
      sessionStorage.removeItem('dr_joshi_admin_session');
      localStorage.removeItem('dr_joshi_admin_session');
    } catch {
      // ignore
    }
    setUser(null);
    if (auth) {
      try {
        await fbSignOut(auth);
      } catch {
        // ignore
      }
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAdmin: !!user,
        login,
        logout,
        authLoading
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};
