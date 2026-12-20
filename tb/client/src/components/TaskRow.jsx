import { HEALTH, formatDate, hours } from '../util.js';
import Pill from './Pill.jsx';

export default function TaskRow({ task, onOpen, onToggle }) {
  const h = HEALTH[task.health];
  const done = task.status === 'done';
  return (
    <div className="row">
      {onToggle && (
        <button className={`check ${done ? 'on' : ''}`} onClick={() => onToggle(task)}
          disabled={task.health === 'blocked' && !done} aria-label={done ? 'Mark as not done' : 'Mark as done'}
          title={task.health === 'blocked' && !done ? 'Blocked. Finish the tasks it waits on first' : ''}>{done ? '✓' : ''}</button>
      )}
      <button className="row-main" onClick={() => onOpen(task.id)}>
        <span className={`row-title ${done ? 'struck' : ''}`}>{task.title}</span>
        <span className="row-meta">
          {task.projectName}
          {task.estimateHours != null && ` · ${hours(task.estimateHours)}`}
          {task.priority === 'high' && ' · High priority'}
          {task.dueDate && ` · Due ${formatDate(task.dueDate)}`}
        </span>
      </button>
      <Pill cls={h.cls}>{h.label}</Pill>
    </div>
  );
}
