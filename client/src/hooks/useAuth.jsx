import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import * as authApi from "../api/auth.js";
import { setUnauthorizedHandler, tokenStore } from "../api/client.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(() => !tokenStore.get());

  const clearSession = useCallback(() => {
    tokenStore.set(null);
    setUser(null);
  }, []);

  const signOut = useCallback(() => {
    authApi.logout().catch(() => {});
    clearSession();
  }, [clearSession]);

  useEffect(() => {
    setUnauthorizedHandler(clearSession);
    if (!tokenStore.get()) return;
    authApi
      .me()
      .then(({ user: current }) => setUser(current))
      .catch(clearSession)
      .finally(() => setReady(true));
  }, [clearSession]);

  const value = useMemo(() => {
    const accept = ({ token, user: next }) => {
      tokenStore.set(token);
      setUser(next);
    };
    return {
      user,
      ready,
      signOut,
      signIn: (email, password) => authApi.login(email, password).then(accept),
      signUp: (name, email, password) => authApi.register(name, email, password).then(accept),
    };
  }, [user, ready, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
