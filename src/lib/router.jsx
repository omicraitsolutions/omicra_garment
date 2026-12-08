import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

/*
 * Minimal client-side router (history API). Kept in-house so the app has
 * fewer dependencies; supports path params (/orders/:id) and query params.
 * Hosting must rewrite unknown paths to index.html (see README).
 */
const RouterContext = createContext(null);
const ParamsContext = createContext({});

function currentLocation() {
  return { pathname: window.location.pathname, search: window.location.search };
}

export function Router({ children }) {
  const [location, setLocation] = useState(currentLocation);

  useEffect(() => {
    const onPop = () => setLocation(currentLocation());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((to, { replace = false, scroll = true } = {}) => {
    if (typeof to === 'number') {
      window.history.go(to);
      return;
    }
    if (replace) window.history.replaceState({}, '', to);
    else window.history.pushState({}, '', to);
    setLocation(currentLocation());
    if (scroll) window.scrollTo(0, 0);
  }, []);

  const value = useMemo(() => ({ location, navigate }), [location, navigate]);
  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useLocation() {
  return useContext(RouterContext).location;
}

export function useNavigate() {
  return useContext(RouterContext).navigate;
}

export function useParams() {
  return useContext(ParamsContext);
}

/** Read/write a single query-string parameter (replaces history entry). */
export function useSearchParam(name, fallback = '') {
  const { location, navigate } = useContext(RouterContext);
  const params = new URLSearchParams(location.search);
  const value = params.get(name) ?? fallback;
  const setValue = useCallback(
    (next) => {
      const p = new URLSearchParams(window.location.search);
      if (next === '' || next === null || next === undefined || next === fallback) p.delete(name);
      else p.set(name, next);
      const qs = p.toString();
      navigate(`${window.location.pathname}${qs ? `?${qs}` : ''}`, { replace: true, scroll: false });
    },
    [name, fallback, navigate],
  );
  return [value, setValue];
}

function matchPath(pattern, pathname) {
  const p = pattern.replace(/\/+$/, '') || '/';
  const a = pathname.replace(/\/+$/, '') || '/';
  const pp = p.split('/');
  const ap = a.split('/');
  if (pp.length !== ap.length) return null;
  const params = {};
  for (let i = 0; i < pp.length; i += 1) {
    if (pp[i].startsWith(':')) params[pp[i].slice(1)] = decodeURIComponent(ap[i]);
    else if (pp[i] !== ap[i]) return null;
  }
  return params;
}

/** Renders the first matching route: routes = [{ path, render }] */
export function Routes({ routes, fallback = null }) {
  const { pathname } = useLocation();
  for (const r of routes) {
    const params = matchPath(r.path, pathname);
    if (params) return <ParamsContext.Provider value={params}>{r.render(params)}</ParamsContext.Provider>;
  }
  return fallback;
}

export function Link({ to, children, onClick, replace, ...rest }) {
  const navigate = useNavigate();
  return (
    <a
      href={to}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        navigate(to, { replace });
      }}
      {...rest}
    >
      {children}
    </a>
  );
}

export function isActivePath(pathname, to, exact = false) {
  if (exact || to === '/') return pathname === to;
  return pathname === to || pathname.startsWith(`${to}/`);
}
