import { useCallback, useEffect, useState } from 'react';
import { del, errorMessage, fieldErrors, get, patch, post } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useToast } from '../toast.jsx';
import { STATUSES, formatDateTime } from '../util.js';
import Modal from './Modal.jsx';

const blank = (status) => ({ title: '', description: '', priority: 'medium', dueDate: '', estimateHours: '', nextAction: '', assigneeId: '', status: status || 'todo' });

export default function TaskModal({ taskId, projectId: initialProject, status, onClose, onSaved, onChanged }) {
  const { user } = useAuth();
  const toast = useToast();
  const editing = !!taskId;
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState(initialProject || '');
  const [members, setMembers] = useState([]);
  const [siblings, setSiblings] = useState([]);
  const [task, setTask] = useState(null);
  const [form, setForm] = useState({ ...blank(status), assigneeId: String(user.id) });
  const [more, setMore] = useState(editing);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [loadError, setLoadError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [comment, setComment] = useState('');
  const [depPick, setDepPick] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const loadTask = useCallback(async () => {
    try {
      const t = await get(`/tasks/${taskId}`);
      setTask(t); setProjectId(t.projectId);
      setForm({ title: t.title, description: t.description || '', priority: t.priority, dueDate: t.dueDate || '',
        estimateHours: t.estimateHours ?? '', nextAction: t.nextAction || '', assigneeId: t.assigneeId ? String(t.assigneeId) : '', status: t.status });
    } catch (e) { setLoadError(errorMessage(e)); }
  }, [taskId]);

  useEffect(() => { if (editing) loadTask(); }, [editing, loadTask]);

  useEffect(() => {
    if (editing || initialProject) return;
    get('/projects').then((p) => { setProjects(p); if (p.length === 1) setProjectId(p[0].id); }).catch((e) => setLoadError(errorMessage(e)));
  }, [editing, initialProject]);

  useEffect(() => {
    if (!projectId) return;
    get(`/projects/${projectId}`).then((p) => setMembers(p.members)).catch(() => {});
    if (editing) get(`/projects/${projectId}/tasks`).then((d) => setSiblings(d.tasks)).catch(() => {});
  }, [projectId, editing]);

  async function save(e) {
    e.preventDefault();
    setErrors({});
    if (!editing && !projectId) { setErrors({ project: 'Choose a project' }); return; }
    const body = {
      title: form.title, description: form.description || null, priority: form.priority, status: form.status,
      dueDate: form.dueDate || null, estimateHours: form.estimateHours === '' ? null : Number(form.estimateHours),
      nextAction: form.nextAction || null, assigneeId: form.assigneeId ? Number(form.assigneeId) : null,
    };
    setSaving(true);
    try {
      if (editing) await patch(`/tasks/${taskId}`, { ...body, updatedAt: task.updatedAt });
      else await post(`/projects/${projectId}/tasks`, body);
      toast(editing ? 'Task saved' : 'Task created');
      onSaved();
    } catch (err) {
      setErrors(fieldErrors(err));
      toast(errorMessage(err), 'error');
    } finally { setSaving(false); }
  }

  async function run(fn, okMsg) {
    try { await fn(); if (okMsg) toast(okMsg); await loadTask(); onChanged?.(); } catch (err) { toast(errorMessage(err), 'error'); }
  }
  const addDep = () => depPick && run(() => post(`/tasks/${taskId}/dependencies`, { dependsOnId: Number(depPick) }).then(() => setDepPick('')), 'Dependency added');
  const removeDep = (id) => run(() => del(`/tasks/${taskId}/dependencies/${id}`), 'Dependency removed');
  const addComment = () => comment.trim() && run(() => post(`/tasks/${taskId}/comments`, { body: comment }).then(() => setComment('')), 'Comment added');
  async function remove() {
    try { await del(`/tasks/${taskId}`); toast('Task deleted'); onSaved(); } catch (err) { toast(errorMessage(err), 'error'); }
  }

  const depIds = new Set((task?.dependsOn || []).map((d) => d.id));
  const pickable = siblings.filter((s) => s.id !== taskId && s.status !== 'done' && !depIds.has(s.id));

  return (
    <Modal title={editing ? 'Task details' : 'New task'} onClose={onClose} wide={editing}>
      {loadError ? <p className="error-text">{loadError}</p> : editing && !task ? <p className="muted">Loading…</p> : (
        <form onSubmit={save} noValidate>
          {!editing && !initialProject && (
            <label className="field">Project
              <select value={projectId} onChange={(e) => setProjectId(Number(e.target.value))}>
                <option value="">Choose a project</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              {errors.project && <span className="error-text">{errors.project}</span>}
              {!projects.length && <span className="hint">You need a project first. Create one on the Projects page.</span>}
            </label>
          )}
          {task?.openBlockers > 0 && (
            <div className="banner warn">Blocked by {task.dependsOn.filter((d) => d.status !== 'done').map((d) => d.title).join(', ')}</div>
          )}
          <label className="field">Title
            <input value={form.title} onChange={set('title')} maxLength={200} placeholder="What needs to be done?" />
            {errors.title && <span className="error-text">{errors.title}</span>}
          </label>
          <div className="grid2">
            <label className="field">Due date
              <input type="date" value={form.dueDate} onChange={set('dueDate')} />
              {errors.dueDate && <span className="error-text">{errors.dueDate}</span>}
            </label>
            <label className="field">Estimate (hours)
              <input type="number" min="0.5" step="0.5" value={form.estimateHours} onChange={set('estimateHours')} placeholder="e.g. 2" />
              {errors.estimateHours && <span className="error-text">{errors.estimateHours}</span>}
            </label>
          </div>
          {!more && <button type="button" className="link" onClick={() => setMore(true)}>More options</button>}
          {more && (
            <>
              <div className="grid2">
                <label className="field">Priority
                  <select value={form.priority} onChange={set('priority')}>
                    <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
                  </select>
                </label>
                <label className="field">Status
                  <select value={form.status} onChange={set('status')}>
                    {STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                  </select>
                </label>
              </div>
              <label className="field">Assignee
                <select value={form.assigneeId} onChange={set('assigneeId')}>
                  <option value="">Unassigned</option>
                  {members.map((m) => <option key={m.id} value={m.id}>{m.name}{m.id === user.id ? ' (you)' : ''}</option>)}
                </select>
                {errors.assigneeId && <span className="error-text">{errors.assigneeId}</span>}
              </label>
              <label className="field">Next action
                <input value={form.nextAction} onChange={set('nextAction')} maxLength={255} placeholder="The very next step, e.g. Email the supervisor" />
              </label>
              <label className="field">Description
                <textarea rows="3" value={form.description} onChange={set('description')} />
              </label>
            </>
          )}
          <div className="modal-actions">
            {editing && (confirmDelete ? (
              <span className="confirm">Delete this task?
                <button type="button" className="btn danger sm" onClick={remove}>Yes, delete</button>
                <button type="button" className="btn ghost sm" onClick={() => setConfirmDelete(false)}>Cancel</button>
              </span>
            ) : <button type="button" className="btn ghost danger-text" onClick={() => setConfirmDelete(true)}>Delete</button>)}
            <span className="spacer" />
            <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
            <button className="btn primary" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Create task'}</button>
          </div>
        </form>
      )}

      {editing && task && (
        <>
          <section className="sub">
            <h3>Waiting on</h3>
            {task.dependsOn.length === 0 && <p className="muted">This task does not depend on anything.</p>}
            <ul className="plain">
              {task.dependsOn.map((d) => (
                <li key={d.id}><span>{d.title} <span className={`pill ${d.status === 'done' ? 'ok' : 'warn'}`}>{d.status === 'done' ? 'Done' : 'Open'}</span></span>
                  <button className="link" onClick={() => removeDep(d.id)}>Remove</button></li>
              ))}
            </ul>
            {pickable.length > 0 && (
              <div className="inline">
                <select value={depPick} onChange={(e) => setDepPick(e.target.value)} aria-label="Task this one waits on">
                  <option value="">Choose a task to wait on</option>
                  {pickable.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
                </select>
                <button className="btn ghost" onClick={addDep} disabled={!depPick}>Add</button>
              </div>
            )}
            {task.blocks.length > 0 && <p className="hint">Blocking: {task.blocks.map((b) => b.title).join(', ')}</p>}
          </section>
          <section className="sub">
            <h3>Comments</h3>
            {task.comments.length === 0 && <p className="muted">No comments yet.</p>}
            <ul className="plain comments">
              {task.comments.map((c) => (
                <li key={c.id}><strong>{c.userName}</strong> <span className="muted">{formatDateTime(c.createdAt)}</span><p>{c.body}</p></li>
              ))}
            </ul>
            <div className="inline">
              <input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Write a comment" maxLength={2000}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addComment())} />
              <button className="btn ghost" onClick={addComment} disabled={!comment.trim()}>Comment</button>
            </div>
          </section>
        </>
      )}
    </Modal>
  );
}
