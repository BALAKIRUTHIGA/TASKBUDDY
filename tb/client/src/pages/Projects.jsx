import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { errorMessage, fieldErrors, get, post } from '../api.js';
import { useApp } from '../components/Layout.jsx';
import Modal from '../components/Modal.jsx';
import { useToast } from '../toast.jsx';
import { formatDate } from '../util.js';

function NewProject({ onClose }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState({ name: '', description: '', deadline: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  async function submit(e) {
    e.preventDefault(); setErrors({}); setBusy(true);
    try {
      const { id } = await post('/projects', { name: form.name, description: form.description || null, deadline: form.deadline || null });
      toast('Project created'); navigate(`/projects/${id}`);
    } catch (err) { setErrors(fieldErrors(err)); toast(errorMessage(err), 'error'); } finally { setBusy(false); }
  }
  return (
    <Modal title="New project" onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <label className="field">Project name
          <input value={form.name} onChange={set('name')} maxLength={120} placeholder="e.g. Final year project" />
          {errors.name && <span className="error-text">{errors.name}</span>}
        </label>
        <label className="field">Deadline
          <input type="date" value={form.deadline} onChange={set('deadline')} />
          <span className="hint">With a deadline, Task Buddy can tell you if the plan is realistic.</span>
        </label>
        <label className="field">Description (optional)
          <textarea rows="3" value={form.description} onChange={set('description')} />
        </label>
        <div className="modal-actions"><span className="spacer" />
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Creating…' : 'Create project'}</button>
        </div>
      </form>
    </Modal>
  );
}

export default function Projects() {
  const { version } = useApp();
  const [archived, setArchived] = useState(false);
  const [projects, setProjects] = useState(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    let alive = true;
    setProjects(null);
    get('/projects', { status: archived ? 'archived' : 'active' }).then((d) => alive && (setProjects(d), setError(''))).catch((e) => alive && setError(errorMessage(e)));
    return () => { alive = false; };
  }, [archived, version]);

  return (
    <div className="stack">
      <div className="page-head">
        <h1>Projects</h1>
        <div className="inline">
          <button className="btn ghost" onClick={() => setArchived(!archived)}>{archived ? 'Show active' : 'Show archived'}</button>
          <button className="btn primary" onClick={() => setCreating(true)}>New project</button>
        </div>
      </div>
      {error && <div className="banner bad">{error}</div>}
      {!projects && !error && <p className="muted">Loading…</p>}
      {projects && projects.length === 0 && (
        <div className="card empty">
          <img src="/img/board.jpg" alt="" />
          <h3>{archived ? 'No archived projects' : 'No projects yet'}</h3>
          {!archived && <><p>A project holds your tasks, team and deadline.</p><button className="btn primary" onClick={() => setCreating(true)}>Create your first project</button></>}
        </div>
      )}
      <div className="grid-cards">
        {projects?.map((p) => {
          const pct = p.totalTasks ? Math.round((p.doneTasks / p.totalTasks) * 100) : 0;
          return (
            <Link to={`/projects/${p.id}`} className="card project-card" key={p.id}>
              <h3>{p.name}</h3>
              <p className="muted">{p.deadline ? `Due ${formatDate(p.deadline)}` : 'No deadline'} · {p.memberCount} member{p.memberCount === 1 ? '' : 's'}</p>
              <div className="bar" role="img" aria-label={`${pct}% complete`}><span style={{ width: `${pct}%` }} /></div>
              <p className="muted">{p.doneTasks} of {p.totalTasks} tasks done</p>
            </Link>
          );
        })}
      </div>
      {creating && <NewProject onClose={() => setCreating(false)} />}
    </div>
  );
}
