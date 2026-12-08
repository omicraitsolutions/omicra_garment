import { useEffect, useState } from 'react';
import { getInstallState, promptInstall, subscribeInstall } from './pwa';

/**
 * "Install app" button.
 *  - Chrome / Edge / Android: opens the browser's install dialog.
 *  - iPhone / iPad (Safari has no install dialog): shows the 2-step instructions.
 *  - Already installed, or a browser that cannot install: renders nothing.
 */
export default function InstallButton({ className = '', label = 'Install app', compact = false }) {
  const [state, setState] = useState(getInstallState);
  const [showIosHelp, setShowIosHelp] = useState(false);
  useEffect(() => subscribeInstall(setState), []);

  if (state.installed || (!state.canPrompt && !state.iosManual)) return null;

  const onClick = () => (state.canPrompt ? promptInstall() : setShowIosHelp(true));

  return (
    <>
      <button type="button" onClick={onClick} className={className} title={label} aria-label={label}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 21h14" />
        </svg>
        {!compact && <span>{label}</span>}
      </button>
      {showIosHelp && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 p-4 sm:items-center" onClick={() => setShowIosHelp(false)}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 text-left text-slate-800 shadow-xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Install on iPhone or iPad">
            <h2 className="text-lg font-semibold">Install on iPhone / iPad</h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm">
              <li>Tap the <b>Share</b> button <span aria-hidden="true">(square with an arrow)</span> in Safari&apos;s toolbar.</li>
              <li>Choose <b>Add to Home Screen</b>, then tap <b>Add</b>.</li>
            </ol>
            <p className="mt-3 text-xs text-slate-500">The app then opens full-screen from its own icon, like any other app.</p>
            <button type="button" onClick={() => setShowIosHelp(false)} className="mt-4 w-full rounded-lg bg-slate-900 py-2.5 text-sm font-semibold text-white">Got it</button>
          </div>
        </div>
      )}
    </>
  );
}
