import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import Logo from './Logo.jsx';
import TaskModal from './TaskModal.jsx';
import { initials } from '../util.js';

const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);

const ICONS = {
  home: 'M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z',
  tasks: 'M9 11l3 3 8-8M4 12v7a1 1 0 001 1h14a1 1 0 001-1v-5',
  projects: 'M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z',
  settings: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19 12a7 7 0 00-.1-1.2l2-1.5-2-3.4-2.3.9a7 7 0 00-2-1.2L14.2 3h-4l-.4 2.6a7 7 0 00-2 1.2l-2.3-.9-2 3.4 2 1.5a7 7 0 000 2.4l-2 1.5 2 3.4 2.3-.9a7 7 0 002 1.2l.4 2.6h4l.4-2.6a7 7 0 002-1.2l2.3.9 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z',
};
const Icon = ({ name }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]} /></svg>
);
const NAV = [
  { to: '/', label: 'Home', icon: 'home', end: true },
  { to: '/tasks', label: 'Tasks', icon: 'tasks' },
  { to: '/projects', label: 'Projects', icon: 'projects' },
  { to: '/settings', label: 'Settings', icon: 'settings' },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const [version, setVersion] = useState(0);
  const [modal, setModal] = useState(null);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const ctx = useMemo(() => ({
    version, refresh,
    openTask: (taskId) => setModal({ taskId }),
    newTask: (projectId, status) => setModal({ projectId, status }),
  }), [version, refresh]);

  // Quick action: press "n" anywhere (outside inputs) to create a task
  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target.tagName;
      if (e.key === 'n' && !e.metaKey && !e.ctrlKey && !['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) setModal((m) => m || {});
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <AppContext.Provider value={ctx}>
      <div className="shell">
        <aside className="sidebar">
          <Logo />
          <nav aria-label="Main">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} className="nav-link"><Icon name={n.icon} />{n.label}</NavLink>
            ))}
          </nav>
          <div className="sidebar-user">
            <span className="avatar">{initials(user.name)}</span>
            <div className="who"><strong>{user.name}</strong><button className="link" onClick={logout}>Sign out</button></div>
          </div>
        </aside>
        <div className="main">
          <header className="topbar">
            <div className="topbar-logo"><Logo size={28} /></div>
            <button className="btn primary" onClick={() => setModal({})}>+ New task <kbd>N</kbd></button>
          </header>
          <main className="content"><Outlet /></main>
        </div>
        <nav className="bottom-nav" aria-label="Main">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className="bn-link"><Icon name={n.icon} /><span>{n.label}</span></NavLink>
          ))}
        </nav>
      </div>
      {modal && (
        <TaskModal {...modal} onClose={() => setModal(null)} onChanged={refresh}
          onSaved={() => { refresh(); setModal(null); }} />
      )}
    </AppContext.Provider>
  );
}
