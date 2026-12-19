import { useState } from 'react';
import {
  LuBoxes, LuChartColumn, LuClipboardList, LuContact, LuEllipsis, LuFactory, LuHandshake,
  LuCircleHelp, LuLayoutDashboard, LuLogOut, LuSettings, LuUsers, LuWallet, LuX,
} from 'react-icons/lu';
import { useAuth } from '../lib/auth';
import { Link, isActivePath, useLocation } from '../lib/router';
import { cx } from './ui';
import TourHost from './Tour';
import InstallButton from '../pwa/InstallButton';
import { OmicraMark, PoweredByOmicra } from '../brand/Omicra';

function navGroups(can, isOwner) {
  return [
    { label: null, items: [{ to: '/', label: 'Dashboard', icon: LuLayoutDashboard, exact: true }, { to: '/guide', label: 'User guide', icon: LuCircleHelp }] },
    {
      label: 'Operations',
      items: [
        { to: '/orders', label: 'Orders', icon: LuClipboardList },
        { to: '/production', label: 'Production', icon: LuFactory },
        { to: '/inventory', label: 'Fabric inventory', icon: LuBoxes },
      ],
    },
    {
      label: 'People',
      items: [
        { to: '/customers', label: 'Customers', icon: LuContact },
        { to: '/contractors', label: 'Contractors', icon: LuHandshake },
        { to: '/employees', label: 'Employees', icon: LuUsers },
      ],
    },
    {
      label: 'Business',
      items: [
        can('finance.view') && { to: '/finance', label: 'Finance', icon: LuWallet },
        can('reports.view') && { to: '/reports', label: 'Reports', icon: LuChartColumn },
        (can('setup.manage') || isOwner) && { to: '/setup', label: 'Setup', icon: LuSettings },
      ].filter(Boolean),
    },
  ].filter((g) => g.items.length);
}

/** Marks sidebar items so the guided tour can point at them. */
const tourKey = (to) => (to === '/' ? 'nav-home' : `nav-${to.slice(1)}`);

function initials(name) {
  return (name || '?').split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
}

export default function AppLayout({ children }) {
  const { profile, settings, can, isOwner, signOut } = useAuth();
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const groups = navGroups(can, isOwner);
  const all = groups.flatMap((g) => g.items);
  const bottom = [
    all.find((i) => i.to === '/'),
    all.find((i) => i.to === '/orders'),
    all.find((i) => i.to === '/production'),
    all.find((i) => i.to === '/finance') || all.find((i) => i.to === '/inventory'),
  ].filter(Boolean);

  return (
    <div className="min-h-dvh bg-white lg:flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 border-r border-line bg-surface/60">
        <div className="flex h-16 items-center gap-2.5 px-5 border-b border-line">
          <div className="flex size-8 items-center justify-center rounded-md bg-navy-900">
            <OmicraMark size={22} ring="#FFFFFF" title="Omicra Garment" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900">{settings?.business_name || 'Omicra Garment'}</p>
            <p className="text-[11px] text-slate-500">Omicra Garment</p>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Main">
          {groups.map((g) => (
            <div key={g.label || 'main'} data-tour={g.label === 'People' ? 'nav-people' : g.label === 'Business' ? 'nav-business' : undefined}>
              {g.label && <p className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{g.label}</p>}
              <ul className="space-y-0.5">
                {g.items.map((i) => {
                  const active = isActivePath(pathname, i.to, i.exact);
                  return (
                    <li key={i.to}>
                      <Link to={i.to} aria-current={active ? 'page' : undefined} data-tour={tourKey(i.to)}
                        className={cx('flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors',
                          active ? 'bg-white text-navy-900 font-medium shadow-xs ring-1 ring-line' : 'text-slate-600 hover:bg-white hover:text-slate-900')}>
                        <i.icon className={cx('size-4.5', active ? 'text-navy-800' : 'text-slate-400')} />
                        {i.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="border-t border-line p-3">
          <PoweredByOmicra className="mb-2 px-2 text-slate-500" />
          <div className="flex items-center gap-2.5 rounded-md px-2 py-1.5">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-navy-100 text-xs font-semibold text-navy-800">{initials(profile?.full_name)}</div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-800">{profile?.full_name || profile?.email}</p>
              <p className="text-[11px] capitalize text-slate-500">{profile?.role}</p>
            </div>
            <button type="button" onClick={signOut} title="Sign out" aria-label="Sign out" className="rounded-md p-1.5 text-slate-400 hover:bg-white hover:text-slate-700">
              <LuLogOut className="size-4" />
            </button>
          </div>
          <InstallButton className="mt-2 flex w-full items-center justify-center gap-2 rounded-md bg-navy-900 py-2 text-xs font-medium text-white hover:bg-navy-800" />
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-white/95 px-4 backdrop-blur lg:hidden">
        <div className="flex items-center gap-2">
          <div className="flex size-7 items-center justify-center rounded-md bg-navy-900"><OmicraMark size={18} ring="#FFFFFF" title="Omicra Garment" /></div>
          <p className="max-w-[60vw] truncate text-sm font-semibold text-slate-900">{settings?.business_name || 'Omicra Garment'}</p>
        </div>
        <div className="flex items-center gap-2">
          <InstallButton compact className="flex size-8 items-center justify-center rounded-full bg-navy-900 text-white" />
          <div className="flex size-8 items-center justify-center rounded-full bg-navy-100 text-xs font-semibold text-navy-800">{initials(profile?.full_name)}</div>
        </div>
      </header>

      <TourHost />
      <main className="min-w-0 flex-1 lg:pl-60">
        <div className="mx-auto max-w-[1400px] px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-12 lg:pt-7">{children}</div>
      </main>

      {/* Mobile bottom navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white pb-safe lg:hidden" aria-label="Main">
        <ul className="grid grid-cols-5">
          {bottom.map((i) => {
            const active = isActivePath(pathname, i.to, i.exact);
            return (
              <li key={i.to}>
                <Link to={i.to} className={cx('flex flex-col items-center gap-0.5 py-2 text-[11px]', active ? 'text-navy-900 font-medium' : 'text-slate-500')}>
                  <i.icon className="size-5" />
                  <span className="truncate max-w-full px-1">{i.label === 'Fabric inventory' ? 'Fabric' : i.label}</span>
                </Link>
              </li>
            );
          })}
          <li>
            <button type="button" onClick={() => setMoreOpen(true)} className="flex w-full flex-col items-center gap-0.5 py-2 text-[11px] text-slate-500">
              <LuEllipsis className="size-5" />
              More
            </button>
          </li>
        </ul>
      </nav>

      {moreOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="All sections">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setMoreOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-xl bg-white p-4 pb-safe">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-semibold text-slate-900">All sections</p>
              <button type="button" onClick={() => setMoreOpen(false)} className="rounded-md p-1.5 text-slate-500" aria-label="Close"><LuX className="size-5" /></button>
            </div>
            {groups.map((g) => (
              <div key={g.label || 'main'} className="mb-3">
                {g.label && <p className="px-1 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{g.label}</p>}
                <div className="grid grid-cols-3 gap-2">
                  {g.items.map((i) => (
                    <Link key={i.to} to={i.to} onClick={() => setMoreOpen(false)}
                      className={cx('flex flex-col items-center gap-1.5 rounded-lg border p-3 text-center text-xs',
                        isActivePath(pathname, i.to, i.exact) ? 'border-navy-300 bg-navy-50 text-navy-900' : 'border-line text-slate-700')}>
                      <i.icon className="size-5" />
                      {i.label}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
            <button type="button" onClick={signOut} className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-line py-2.5 text-sm text-slate-700">
              <LuLogOut className="size-4" /> Sign out ({profile?.full_name || profile?.email})
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
