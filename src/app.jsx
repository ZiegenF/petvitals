import React from 'react';
import { HashRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { supabase, run } from './supabase';
import { Login } from './login';
import { About } from './about';
import { MyPets } from './owner/myPets';
import { LogToday } from './owner/logToday';
import { PetDetail } from './petDetail';
import { ClinicDashboard } from './vet/clinicDashboard';
import { Schedule } from './vet/schedule';
import { Patients } from './vet/patients';
import { VisitForm } from './vet/visitForm';

// Who is signed in: { email, type: 'owner' | 'vet', profile }
export const UserContext = React.createContext(null);

export default function App() {
  const [user, setUser] = React.useState(null);
  const [checking, setChecking] = React.useState(true);
  const [authError, setAuthError] = React.useState('');

  async function loadUser(session) {
    if (!session) {
      setUser(null);
      return;
    }
    try {
      const type = await run(supabase.rpc('my_user_type'));
      let profile = null;
      if (type === 'owner') {
        const id = await run(supabase.rpc('my_owner_id'));
        profile = await run(supabase.from('owner').select('*').eq('owner_id', id).single());
      } else if (type === 'vet') {
        const id = await run(supabase.rpc('my_vet_id'));
        profile = await run(supabase.from('veterinarian').select('*, clinic(*)').eq('vet_id', id).single());
      }
      if (!type || !profile) {
        setAuthError('This login is not set up as a PetVitals owner or veterinarian.');
        await supabase.auth.signOut();
        setUser(null);
        return;
      }
      setAuthError('');
      setUser({ email: session.user.email, type, profile });
    } catch (err) {
      setAuthError(err.message);
      setUser(null);
    }
  }

  React.useEffect(() => {
    supabase.auth.getSession().then(({ data }) => loadUser(data.session).finally(() => setChecking(false)));
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') setTimeout(() => loadUser(session), 0);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  async function logout() {
    await supabase.auth.signOut();
    setUser(null);
  }

  const isOwner = user?.type === 'owner';
  const isVet = user?.type === 'vet';
  const home = isOwner ? '/pets' : isVet ? '/clinic' : '/';

  return (
    <UserContext.Provider value={user}>
      <HashRouter>
        <header>
          <div className="container header-inner">
            <h1 className="logo">PetVitals 🐾</h1>
            <nav className="site-nav">
              {!user && <NavLink to="/" end>Sign in</NavLink>}
              {isOwner && <NavLink to="/pets">My Pets</NavLink>}
              {isOwner && <NavLink to="/log">Log Today</NavLink>}
              {isVet && <NavLink to="/clinic">Dashboard</NavLink>}
              {isVet && <NavLink to="/schedule">Schedule</NavLink>}
              {isVet && <NavLink to="/patients">Patients</NavLink>}
              {isVet && <NavLink to="/visit/new">Record Visit</NavLink>}
              <NavLink to="/about">About</NavLink>
              {user && (
                <button type="button" className="nav-button" onClick={logout}>Sign out</button>
              )}
            </nav>
          </div>
        </header>

        {user && (
          <div className="container pt-3">
            <span className="user-badge">
              {isOwner ? '🏠 Pet owner' : '🩺 Veterinarian'} ·{' '}
              <strong>
                {isOwner
                  ? `${user.profile.first_name} ${user.profile.last_name}`
                  : `Dr. ${user.profile.first_name} ${user.profile.last_name}, ${user.profile.clinic.name}`}
              </strong>
            </span>
          </div>
        )}

        {checking ? (
          <main className="container py-5 text-center">Loading…</main>
        ) : (
          <Routes>
            <Route path="/" element={user ? <Navigate to={home} /> : <Login error={authError} />} />
            <Route path="/pets" element={isOwner ? <MyPets /> : <Navigate to="/" />} />
            <Route path="/log" element={isOwner ? <LogToday /> : <Navigate to="/" />} />
            <Route path="/pet/:petId" element={user ? <PetDetail /> : <Navigate to="/" />} />
            <Route path="/clinic" element={isVet ? <ClinicDashboard /> : <Navigate to="/" />} />
            <Route path="/schedule" element={isVet ? <Schedule /> : <Navigate to="/" />} />
            <Route path="/patients" element={isVet ? <Patients /> : <Navigate to="/" />} />
            <Route path="/visit/:visitId" element={isVet ? <VisitForm /> : <Navigate to="/" />} />
            <Route path="/about" element={<About />} />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        )}

        <footer>
          <p className="mb-1">PetVitals · Ziegen Farley · sample data only</p>
          <a href="https://github.com/ZiegenF/petvitals">GitHub</a> ·{' '}
          <a href="/petvitals/case-study/">Case study</a>
        </footer>
      </HashRouter>
    </UserContext.Provider>
  );
}
