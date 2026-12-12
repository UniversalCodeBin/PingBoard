import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import * as authApi from "../api/auth.js";
import { setUnauthorizedHandler, tokenStore } from "../api/client.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(() => !tokenStore.get());

  const signOut = useCallback(() => {
    tokenStore.set(null);
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(signOut);
    if (!tokenStore.get()) return;
    authApi
      .me()
      .then(({ user: current }) => setUser(current))
      .catch(signOut)
      .finally(() => setReady(true));
  }, [signOut]);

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
      signUp: (email, password) => authApi.register(email, password).then(accept),
    };
  }, [user, ready, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
