import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage, get, patch } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useApp } from '../components/Layout.jsx';
import Pill from '../components/Pill.jsx';
import { useToast } from '../toast.jsx';
import { HEALTH, hours } from '../util.js';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export default function Home() {
  const { user } = useAuth();
  const { version, refresh, openTask, newTask } = useApp();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    get('/dashboard').then((d) => alive && (setData(d), setError(''))).catch((e) => alive && setError(errorMessage(e)));
    return () => { alive = false; };
  }, [version]);

  async function complete(task) {
    try { await patch(`/tasks/${task.id}`, { status: 'done', updatedAt: task.updatedAt }); toast('Task completed'); }
    catch (e) { toast(errorMessage(e), 'error'); }
    refresh();
  }

  if (error) return <div className="banner bad">{error} <button className="link" onClick={refresh}>Try again</button></div>;
  if (!data) return <p className="muted">Loading your plan…</p>;

  const { plan, stats, alerts } = data;
  const pct = plan.capacityHours ? Math.min(100, (plan.plannedHours / plan.capacityHours) * 100) : 0;
  const over = plan.plannedHours > plan.capacityHours;

  return (
    <div className="stack">
      <div>
        <h1>{greeting()}, {user.name.split(' ')[0]}</h1>
        <p className="muted">{plan.items.length ? 'Here is what to focus on today.' : 'You are all clear for now.'}</p>
      </div>

      {alerts.map((a) => (
        <div key={a.projectId} className={`banner ${a.status === 'unlikely' ? 'bad' : 'warn'}`}>
          <span><strong>{a.projectName}</strong> is {a.status === 'unlikely' ? 'unlikely to finish on time' : 'at risk'}{a.shortfallHours ? `: about ${Math.ceil(a.shortfallHours)}h short.` : '.'}</span>
          <Link to={`/projects/${a.projectId}?tab=feasibility`}>View fix</Link>
        </div>
      ))}

      <section className="card hero" aria-labelledby="plan-h">
        <div className="card-head"><h2 id="plan-h">Today’s plan</h2>
          {plan.items.length > 0 && <span className="muted">{plan.items.length} task{plan.items.length === 1 ? '' : 's'}</span>}
        </div>
        {plan.items.length > 0 && (
          <div className="fit">
            <div className="fit-bar" role="img" aria-label={`${hours(plan.plannedHours)} of ${hours(plan.capacityHours)} planned`}>
              <span className={over ? 'over' : ''} style={{ width: `${pct}%` }} />
            </div>
            <p>{hours(plan.plannedHours)} planned of {hours(plan.capacityHours)} available{!over && ` · ${hours(plan.remainingHours)} free`}</p>
          </div>
        )}
        {plan.items.map(({ task, hours: h, reasons, estimated, oversize }) => (
          <div className="plan-item" key={task.id}>
            <button className="check" onClick={() => complete(task)} aria-label={`Mark "${task.title}" as done`} />
            <button className="row-main" onClick={() => openTask(task.id)}>
              <span className="row-title">{task.title}</span>
              <span className="row-meta">{task.projectName} · {hours(h)}{!estimated && ' (no estimate yet)'}</span>
              <span className="why">{reasons.map((r) => <span className="chip" key={r}>{r}</span>)}</span>
              {task.nextAction && <span className="next">Next: {task.nextAction}</span>}
              {oversize && <span className="hint">Bigger than your daily hours. Work on part of it today.</span>}
            </button>
            <Pill cls={HEALTH[task.health].cls}>{HEALTH[task.health].label}</Pill>
          </div>
        ))}

        {plan.items.length === 0 && !data.hasProjects && (
          <div className="empty">
            <img src="/img/team.jpg" alt="" />
            <h3>Start with a project</h3>
            <p>Create a project, add tasks with estimates, and Task Buddy plans your day.</p>
            <Link className="btn primary" to="/projects">Create a project</Link>
          </div>
        )}
        {plan.items.length === 0 && data.hasProjects && (
          <div className="empty">
            <img src="/img/focus.jpg" alt="" />
            <h3>{stats.openTasks === 0 ? 'Nothing assigned to you' : 'Nothing you can start right now'}</h3>
            <p>{stats.openTasks === 0 ? 'Add a task and assign it to yourself to see it here.' : `${plan.blockedCount} task${plan.blockedCount === 1 ? ' is' : 's are'} waiting on something else.`}</p>
            <button className="btn primary" onClick={() => newTask()}>New task</button>
          </div>
        )}

        {plan.deferred.length > 0 && (
          <details className="deferred">
            <summary>{plan.deferred.length} more not in today’s plan</summary>
            {plan.deferred.map(({ task, why }) => (
              <div className="row" key={task.id}>
                <button className="row-main" onClick={() => openTask(task.id)}>
                  <span className="row-title">{task.title}</span><span className="row-meta">{why}</span>
                </button>
              </div>
            ))}
          </details>
        )}
      </section>

      <div className="stats">
        <div className="stat"><strong>{stats.dueSoon}</strong><span>Due soon</span></div>
        <div className={`stat ${stats.overdue ? 'bad' : ''}`}><strong>{stats.overdue}</strong><span>Overdue</span></div>
        <div className={`stat ${stats.blocked ? 'warn' : ''}`}><strong>{stats.blocked}</strong><span>Blocked</span></div>
      </div>
    </div>
  );
}
