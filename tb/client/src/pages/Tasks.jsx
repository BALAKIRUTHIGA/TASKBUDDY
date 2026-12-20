import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage, get, patch } from '../api.js';
import { useApp } from '../components/Layout.jsx';
import TaskRow from '../components/TaskRow.jsx';
import { useToast } from '../toast.jsx';

export default function Tasks() {
  const { version, refresh, openTask, newTask } = useApp();
  const toast = useToast();
  const [show, setShow] = useState('open');
  const [q, setQ] = useState('');
  const [tasks, setTasks] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    setTasks(null);
    get('/tasks/mine', { show }).then((d) => alive && (setTasks(d), setError(''))).catch((e) => alive && setError(errorMessage(e)));
    return () => { alive = false; };
  }, [show, version]);

  async function toggle(task) {
    try { await patch(`/tasks/${task.id}`, { status: task.status === 'done' ? 'todo' : 'done', updatedAt: task.updatedAt }); }
    catch (e) { toast(errorMessage(e), 'error'); }
    refresh();
  }
  const visible = useMemo(() => (tasks || []).filter((t) => t.title.toLowerCase().includes(q.toLowerCase())), [tasks, q]);

  return (
    <div className="stack">
      <div className="page-head"><h1>My tasks</h1></div>
      <div className="toolbar">
        <div className="seg" role="tablist">
          {[['open', 'Open'], ['done', 'Done'], ['all', 'All']].map(([k, l]) => (
            <button key={k} role="tab" aria-selected={show === k} className={show === k ? 'on' : ''} onClick={() => setShow(k)}>{l}</button>
          ))}
        </div>
        <input className="search" type="search" placeholder="Search your tasks" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search your tasks" />
      </div>
      {error && <div className="banner bad">{error}</div>}
      {!tasks && !error && <p className="muted">Loading…</p>}
      {tasks && (
        <section className="card list">
          {visible.length === 0 ? (
            <div className="empty small">
              <h3>{q ? 'No tasks match your search' : show === 'done' ? 'No completed tasks yet' : 'No tasks assigned to you'}</h3>
              {!q && show === 'open' && <><p>Create a task or open a project to pick one up.</p><div className="inline center"><button className="btn primary" onClick={() => newTask()}>New task</button><Link className="btn ghost" to="/projects">Go to projects</Link></div></>}
            </div>
          ) : visible.map((t) => <TaskRow key={t.id} task={t} onOpen={openTask} onToggle={toggle} />)}
        </section>
      )}
    </div>
  );
}
