import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { del, errorMessage, fieldErrors, get, patch, post } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useApp } from '../components/Layout.jsx';
import Pill from '../components/Pill.jsx';
import { useToast } from '../toast.jsx';
import { FEASIBILITY, HEALTH, STATUSES, formatDate, formatDateTime, hours, initials } from '../util.js';

function Board({ tasks, onMove, onAdd, onOpen }) {
  const [over, setOver] = useState(null);
  return (
    <div className="board">
      {STATUSES.map((col) => {
        const items = tasks.filter((t) => t.status === col.key);
        return (
          <section key={col.key} className={`column ${over === col.key ? 'over' : ''}`} aria-label={col.label}
            onDragOver={(e) => { e.preventDefault(); setOver(col.key); }}
            onDragLeave={() => setOver(null)}
            onDrop={(e) => { e.preventDefault(); setOver(null); const t = tasks.find((x) => x.id === Number(e.dataTransfer.getData('text/plain'))); if (t) onMove(t, col.key); }}>
            <header><h3>{col.label} <span className="count">{items.length}</span></h3>
              <button className="icon-btn" onClick={() => onAdd(col.key)} aria-label={`Add task to ${col.label}`}>+</button></header>
            {items.map((t) => (
              <button key={t.id} className="kcard" draggable onClick={() => onOpen(t.id)}
                onDragStart={(e) => e.dataTransfer.setData('text/plain', String(t.id))}>
                <span className="row-title">{t.title}</span>
                <span className="row-meta">
                  {t.dueDate && `Due ${formatDate(t.dueDate)}`}{t.dueDate && t.estimateHours != null && ' · '}{t.estimateHours != null && hours(t.estimateHours)}
                </span>
                <span className="kfoot">
                  {t.health !== 'on_track' && t.health !== 'done' && <Pill cls={HEALTH[t.health].cls}>{HEALTH[t.health].label}</Pill>}
                  {t.priority === 'high' && <Pill cls="muted">High</Pill>}
                  {t.assigneeName && <span className="avatar sm" title={t.assigneeName}>{initials(t.assigneeName)}</span>}
                </span>
              </button>
            ))}
          </section>
        );
      })}
    </div>
  );
}

function FeasibilityTab({ f }) {
  if (!f) return <p className="muted">Loading…</p>;
  const meta = FEASIBILITY[f.status];
  return (
    <div className="grid-feas">
      <section className="card">
        <div className="card-head"><h2>Can this finish on time?</h2><Pill cls={meta.cls}>{meta.label}</Pill></div>
        {f.availableHours != null && (
          <div className="numbers">
            <div><strong>{hours(f.remainingHours)}</strong><span>Work left</span></div>
            <div><strong>{hours(f.availableHours)}</strong><span>Available</span></div>
            <div><strong>{f.workingDays}</strong><span>Working days</span></div>
          </div>
        )}
        <ul className="plain bullets">{f.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
        {f.suggestions.length > 0 && (<><h3>What you can do</h3><ul className="plain bullets">{f.suggestions.map((s) => <li key={s}>{s}</li>)}</ul></>)}
        <p className="hint">{f.caveat}</p>
      </section>
      <img className="side-art" src="/img/timeline.jpg" alt="" />
    </div>
  );
}

function TeamTab({ project, isOwner, onChanged }) {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [form, setForm] = useState({ name: project.name, deadline: project.deadline || '', description: project.description || '' });
  const [errors, setErrors] = useState({});

  async function add(e) {
    e.preventDefault();
    try { await post(`/projects/${project.id}/members`, { email }); setEmail(''); toast('Member added'); onChanged(); }
    catch (err) { toast(errorMessage(err), 'error'); }
  }
  async function remove(m) {
    try { await del(`/projects/${project.id}/members/${m.id}`); toast(m.id === user.id ? 'You left the project' : 'Member removed'); m.id === user.id ? navigate('/projects') : onChanged(); }
    catch (err) { toast(errorMessage(err), 'error'); }
  }
  async function saveDetails(e) {
    e.preventDefault(); setErrors({});
    try { await patch(`/projects/${project.id}`, { name: form.name, deadline: form.deadline || null, description: form.description || null }); toast('Project saved'); onChanged(); }
    catch (err) { setErrors(fieldErrors(err)); toast(errorMessage(err), 'error'); }
  }
  async function setArchived(status) {
    try { await patch(`/projects/${project.id}`, { status }); toast(status === 'archived' ? 'Project archived' : 'Project restored'); status === 'archived' ? navigate('/projects') : onChanged(); }
    catch (err) { toast(errorMessage(err), 'error'); }
  }

  return (
    <div className="stack">
      <section className="card">
        <h2>Members</h2>
        <ul className="plain members">
          {project.members.map((m) => (
            <li key={m.id}>
              <span className="avatar">{initials(m.name)}</span>
              <span className="grow"><strong>{m.name}</strong> {m.role === 'owner' && <Pill cls="muted">Owner</Pill>}<br /><span className="muted">{m.email} · {hours(m.dailyHours)}/day</span></span>
              {((isOwner && m.role !== 'owner') || (m.id === user.id && m.role !== 'owner')) && (
                <button className="link" onClick={() => remove(m)}>{m.id === user.id ? 'Leave' : 'Remove'}</button>)}
            </li>
          ))}
        </ul>
        {isOwner && (
          <form className="inline" onSubmit={add}>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Teammate’s email (they must have an account)" aria-label="Teammate email" />
            <button className="btn primary">Add member</button>
          </form>
        )}
      </section>
      {isOwner && (
        <section className="card">
          <h2>Project details</h2>
          <form onSubmit={saveDetails} noValidate>
            <label className="field">Name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />{errors.name && <span className="error-text">{errors.name}</span>}</label>
            <label className="field">Deadline<input type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} /></label>
            <label className="field">Description<textarea rows="3" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
            <div className="modal-actions">
              {project.status === 'active'
                ? <button type="button" className="btn ghost danger-text" onClick={() => setArchived('archived')}>Archive project</button>
                : <button type="button" className="btn ghost" onClick={() => setArchived('active')}>Restore project</button>}
              <span className="spacer" /><button className="btn primary">Save changes</button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}

function ActivityTab({ projectId, version }) {
  const [items, setItems] = useState(null);
  useEffect(() => { get(`/projects/${projectId}/activity`).then(setItems).catch(() => setItems([])); }, [projectId, version]);
  if (!items) return <p className="muted">Loading…</p>;
  if (!items.length) return <div className="card empty small"><h3>No activity yet</h3><p>Changes to tasks and members will show up here.</p></div>;
  return (
    <section className="card"><ul className="plain activity">
      {items.map((a) => <li key={a.id}><span><strong>{a.userName || 'Someone'}</strong> {a.detail.charAt(0).toLowerCase() + a.detail.slice(1)}</span><span className="muted">{formatDateTime(a.createdAt)}</span></li>)}
    </ul></section>
  );
}

export default function ProjectDetail() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'board';
  const { version, refresh, openTask, newTask } = useApp();
  const toast = useToast();
  const [project, setProject] = useState(null);
  const [tasks, setTasks] = useState(null);
  const [feas, setFeas] = useState(null);
  const [error, setError] = useState('');
  const [mine, setMine] = useState(false);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    try {
      const [p, t, f] = await Promise.all([
        get(`/projects/${id}`),
        get(`/projects/${id}/tasks`, { assignee: mine ? 'me' : undefined, q: q || undefined }),
        get(`/projects/${id}/feasibility`),
      ]);
      setProject(p); setTasks(t.tasks); setFeas(f); setError('');
    } catch (e) { setError(errorMessage(e)); }
  }, [id, mine, q]);

  useEffect(() => { const timer = setTimeout(load, q ? 250 : 0); return () => clearTimeout(timer); }, [load, version]);

  async function move(task, status) {
    if (task.status === status) return;
    try { await patch(`/tasks/${task.id}`, { status, updatedAt: task.updatedAt }); toast(`Moved to ${STATUSES.find((s) => s.key === status).label}`); }
    catch (e) { toast(errorMessage(e), 'error'); }
    refresh(); // always re-read from the database so the board matches what was saved
  }

  if (error) return <div className="banner bad">{error} <Link to="/projects">Back to projects</Link></div>;
  if (!project || !tasks) return <p className="muted">Loading…</p>;

  const isOwner = project.myRole === 'owner';
  const meta = feas ? FEASIBILITY[feas.status] : null;
  const TABS = [['board', 'Board'], ['feasibility', 'Feasibility'], ['team', 'Team'], ['activity', 'Activity']];

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <p className="crumb"><Link to="/projects">Projects</Link></p>
          <h1>{project.name} {project.status === 'archived' && <Pill cls="muted">Archived</Pill>}</h1>
          <p className="muted">{project.deadline ? `Due ${formatDate(project.deadline)}` : 'No deadline'} · {project.members.length} member{project.members.length === 1 ? '' : 's'}</p>
        </div>
        {meta && <button className="pill-btn" onClick={() => setParams({ tab: 'feasibility' })}><Pill cls={meta.cls}>{meta.label}</Pill></button>}
      </div>

      <div className="tabs" role="tablist">
        {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setParams(k === 'board' ? {} : { tab: k })}>{l}</button>)}
      </div>

      {tab === 'board' && (
        <>
          <div className="toolbar">
            <input className="search" type="search" placeholder="Search tasks" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search tasks" />
            <label className="toggle"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> Only my tasks</label>
          </div>
          {tasks.length === 0 && !q && !mine ? (
            <div className="card empty">
              <img src="/img/board.jpg" alt="" />
              <h3>No tasks yet</h3>
              <p>Add a task with a title and an estimate. The board, plan and feasibility check fill in from there.</p>
              <button className="btn primary" onClick={() => newTask(project.id)}>Add the first task</button>
            </div>
          ) : <Board tasks={tasks} onMove={move} onOpen={openTask} onAdd={(status) => newTask(project.id, status)} />}
        </>
      )}
      {tab === 'feasibility' && <FeasibilityTab f={feas} />}
      {tab === 'team' && <TeamTab project={project} isOwner={isOwner} onChanged={refresh} />}
      {tab === 'activity' && <ActivityTab projectId={project.id} version={version} />}
    </div>
  );
}
