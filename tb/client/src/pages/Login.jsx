import { useState } from 'react';
import { errorMessage, fieldErrors } from '../api.js';
import { useAuth } from '../auth.jsx';
import Logo from '../components/Logo.jsx';

export default function Login() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setErrors({}); setFormError(''); setBusy(true);
    try {
      if (mode === 'login') await login(form.email, form.password);
      else await register(form.name, form.email, form.password);
    } catch (err) {
      setErrors(fieldErrors(err));
      setFormError(errorMessage(err));
    } finally { setBusy(false); }
  }

  return (
    <div className="auth">
      <section className="auth-form">
        <Logo size={36} />
        <h1>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
        <p className="muted">{mode === 'login' ? 'Sign in to see today’s plan.' : 'Plan realistically with your team.'}</p>
        <form onSubmit={submit} noValidate>
          {mode === 'register' && (
            <label className="field">Name
              <input value={form.name} onChange={set('name')} autoComplete="name" />
              {errors.name && <span className="error-text">{errors.name}</span>}
            </label>
          )}
          <label className="field">Email
            <input type="email" value={form.email} onChange={set('email')} autoComplete="email" />
            {errors.email && <span className="error-text">{errors.email}</span>}
          </label>
          <label className="field">Password
            <input type="password" value={form.password} onChange={set('password')} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
            {errors.password && <span className="error-text">{errors.password}</span>}
            {mode === 'register' && <span className="hint">At least 8 characters</span>}
          </label>
          {formError && !Object.keys(errors).length && <div className="banner bad" role="alert">{formError}</div>}
          <button className="btn primary block" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
        </form>
        <p className="switch">
          {mode === 'login' ? 'New to Task Buddy?' : 'Already have an account?'}{' '}
          <button className="link" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setErrors({}); setFormError(''); }}>
            {mode === 'login' ? 'Create an account' : 'Sign in'}
          </button>
        </p>
      </section>
      <aside className="auth-art" aria-hidden="true">
        <img src="/img/team.jpg" alt="" />
        <p className="tagline">Plan Realistically. Work Fairly. Finish On Time.</p>
      </aside>
    </div>
  );
}
