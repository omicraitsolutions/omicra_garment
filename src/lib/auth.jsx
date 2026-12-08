import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';
import { one, rpc } from './api';
import { setCurrencySymbol } from './format';

const AuthContext = createContext(null);

/**
 * Session, profile, permissions and business settings for the signed-in
 * user. `can(p)` is for showing/hiding UI only — every permission is also
 * enforced by the database.
 */
export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined);
  const [access, setAccess] = useState(null);
  const [settings, setSettings] = useState(null);
  const [loadingAccess, setLoadingAccess] = useState(false);

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data }) => alive && setSession(data.session ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s ?? null));
    return () => {
      alive = false;
      sub?.subscription?.unsubscribe();
    };
  }, []);

  const loadAccess = useCallback(async () => {
    setLoadingAccess(true);
    try {
      const a = await rpc('my_access');
      setAccess(a);
      if (a?.profile?.is_active) {
        const s = await one('business_settings', (q) => q.eq('id', 1));
        setSettings(s);
        setCurrencySymbol(s?.currency_symbol);
      }
    } catch {
      setAccess(null);
    } finally {
      setLoadingAccess(false);
    }
  }, []);

  useEffect(() => {
    if (session) loadAccess();
    else {
      setAccess(null);
      setSettings(null);
    }
  }, [session?.user?.id, loadAccess]); // eslint-disable-line react-hooks/exhaustive-deps

  const value = useMemo(() => {
    const perms = new Set(access?.permissions || []);
    const profile = access?.profile || null;
    return {
      session,
      user: session?.user || null,
      profile,
      settings,
      loading: session === undefined || (session && loadingAccess && !access),
      isOwner: profile?.role === 'owner' && profile?.is_active,
      can: (p) => perms.has(p),
      reloadAccess: loadAccess,
      reloadSettings: async () => {
        const s = await one('business_settings', (q) => q.eq('id', 1));
        setSettings(s);
        setCurrencySymbol(s?.currency_symbol);
      },
      signOut: () => supabase.auth.signOut(),
    };
  }, [session, access, settings, loadingAccess, loadAccess]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
