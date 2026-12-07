import React from 'react';
import { supabase } from './supabase';

export function Login({ error: outerError }) {
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  async function signIn(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setError(error.message);
    setBusy(false);
  }

  return (
    <main className="container">
      <section className="hero">
        <h2>Home logs and vet records, in one place</h2>
        <p className="lead">
          Owners log weight, meals and activity every day. Their vet sees the same trends,
          vaccine due dates and visit history before the pet walks in the door.
        </p>
      </section>

      <div className="row justify-content-center g-4">
        <div className="col-12 col-md-7 col-lg-5">
          <section className="pv-card">
            <h2 className="h4 mb-3">Sign in</h2>
            <form onSubmit={signIn}>
              <div className="mb-3">
                <label htmlFor="email" className="form-label">Email</label>
                <input id="email" type="email" className="form-control" autoComplete="username" required
                  value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div className="mb-3">
                <label htmlFor="password" className="form-label">Password</label>
                <input id="password" type="password" className="form-control" autoComplete="current-password" required
                  value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
              <button type="submit" className="btn btn-pv w-100" disabled={busy}>
                {busy ? 'Signing in…' : 'Sign in'}
              </button>
              {(error || outerError) && <p className="text-danger mt-3 mb-0">{error || outerError}</p>}
            </form>
          </section>
        </div>
        <div className="col-12 col-md-5 col-lg-4">
          <section className="pv-card h-100">
            <h2 className="h5">Two kinds of users</h2>
            <p className="mb-2"><strong>🏠 Pet owners</strong> see their own pets, log each day, and track vaccines and appointments.</p>
            <p className="mb-0"><strong>🩺 Veterinarians</strong> see their clinic's patients, the schedule, and the clinic dashboard, and record visits.</p>
          </section>
        </div>
      </div>
    </main>
  );
}
