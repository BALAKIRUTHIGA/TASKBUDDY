import { useState } from 'react';
import { errorMessage, fieldErrors } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useToast } from '../toast.jsx';

export default function Settings() {
  const { user, updateProfile } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(user.name);
  const [dailyHours, setDailyHours] = useState(user.dailyHours);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  async function save(e) {
    e.preventDefault(); setErrors({}); setBusy(true);
    try { await updateProfile({ name, dailyHours: Number(dailyHours) }); toast('Settings saved'); }
    catch (err) { setErrors(fieldErrors(err)); toast(errorMessage(err), 'error'); } finally { setBusy(false); }
  }
  return (
    <div className="stack narrow">
      <h1>Settings</h1>
      <form className="card" onSubmit={save} noValidate>
        <label className="field">Name<input value={name} onChange={(e) => setName(e.target.value)} />{errors.name && <span className="error-text">{errors.name}</span>}</label>
        <label className="field">Email<input value={user.email} disabled /></label>
        <label className="field">Hours you can work each day
          <input type="number" min="0.5" max="16" step="0.5" value={dailyHours} onChange={(e) => setDailyHours(e.target.value)} />
          {errors.dailyHours && <span className="error-text">{errors.dailyHours}</span>}
          <span className="hint">Today’s plan and project feasibility use this number. Be realistic: include classes and other commitments.</span>
        </label>
        <div className="modal-actions"><span className="spacer" /><button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button></div>
      </form>
    </div>
  );
}
