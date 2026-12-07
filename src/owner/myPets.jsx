import React from 'react';
import { Link } from 'react-router-dom';
import { db, run, fmtDate, fmtDateTime, daysUntil, localDate, addDays } from '../supabase';
import { UserContext } from '../app';
import { Meter } from '../charts';
import { AddPetModal } from './addPetModal';

const EMOJI = { Dog: '🐕', Cat: '🐈', Rabbit: '🐇', 'Guinea Pig': '🐹', Ferret: '🦦', Cockatiel: '🐦', 'Bearded Dragon': '🦎' };

// Owner dashboard: one card per pet plus what needs attention soon
export function MyPets() {
  const user = React.useContext(UserContext);
  const [pets, setPets] = React.useState(null);
  const [vaccines, setVaccines] = React.useState([]);
  const [visits, setVisits] = React.useState([]);
  const [today, setToday] = React.useState({});
  const [error, setError] = React.useState('');
  const [showAdd, setShowAdd] = React.useState(false);

  async function load() {
    try {
      const ownerId = user.profile.owner_id;
      const [p, v, s, f] = await Promise.all([
        run(db.from('pet_health_summary').select('*').eq('owner_id', ownerId).order('pet_name')),
        run(db.from('vaccination_status').select('*').eq('owner_id', ownerId).neq('due_status', 'Current').order('next_due')),
        run(db.from('visit_schedule').select('*').eq('owner_id', ownerId).eq('status', 'Scheduled')
          .gte('scheduled_at', localDate()).order('scheduled_at')),
        run(db.from('feeding').select('pet_id, cups, food(kcal_per_cup)').eq('fed_on', localDate())),
      ]);
      const cal = {};
      f.forEach((x) => { cal[x.pet_id] = (cal[x.pet_id] || 0) + x.cups * x.food.kcal_per_cup; });
      setPets(p); setVaccines(v); setVisits(s); setToday(cal);
    } catch (err) {
      setError(err.message);
    }
  }
  React.useEffect(() => { load(); }, []);

  if (!pets) return <main className="container py-4">{error ? <p className="text-danger">{error}</p> : 'Loading your pets…'}</main>;

  const overweight = pets.filter((p) => p.weight_status === 'Overweight').length;
  const nextVisit = visits[0];

  return (
    <main className="container py-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h2 className="page-title mb-0">My Pets</h2>
        <div className="d-flex gap-2">
          <Link to="/log" className="btn btn-pv">+ Log today</Link>
          <button type="button" className="btn btn-outline-pv" onClick={() => setShowAdd(true)}>+ Add a pet</button>
        </div>
      </div>
      {error && <p className="text-danger">{error}</p>}

      <div className="kpi-row">
        <Kpi label="Pets" value={pets.length} />
        <Kpi label="Above target weight" value={overweight} note={overweight ? 'see cards below' : 'all on track'} />
        <Kpi label="Vaccines due or overdue" value={vaccines.length} note="next 30 days" />
        <Kpi label="Next appointment" value={nextVisit ? fmtDate(nextVisit.visit_date) : 'None'}
          note={nextVisit ? `${nextVisit.pet_name} · ${nextVisit.visit_type}` : 'nothing booked'} small />
      </div>

      <div className="pet-grid mt-4">
        {pets.map((p) => (
          <section key={p.pet_id} className="pv-card pet-card">
            <div className="d-flex justify-content-between align-items-start">
              <div>
                <h3 className="h4 mb-0">{EMOJI[p.species] || '🐾'} {p.pet_name}</h3>
                <p className="text-muted mb-2">{p.breed} · {p.sex === 'M' ? 'Male' : 'Female'} · {p.age_years} yrs</p>
              </div>
              <StatusBadge status={p.weight_status} />
            </div>

            <dl className="pet-stats">
              <dt>Weight</dt>
              <dd>
                <strong>{p.latest_weight_lbs ?? '—'} lbs</strong>
                {p.target_weight_lbs && <span className="text-muted"> · target {p.target_weight_lbs}</span>}
                {p.pct_over_target > 0 && <span className="text-warn"> (+{p.pct_over_target}%)</span>}
              </dd>
              <dt>Calories today</dt>
              <dd><Meter value={today[p.pet_id] ? Math.round(today[p.pet_id]) : null} goal={p.daily_calorie_goal} unit="kcal" /></dd>
              <dt>Activity (7-day avg)</dt>
              <dd><Meter value={p.avg_activity_min_7d} goal={p.daily_activity_goal_min} unit="min" good="over" /></dd>
              <dt>Next vaccine due</dt>
              <dd>{p.next_vaccine_due ? fmtDate(p.next_vaccine_due) : '—'}{p.overdue_vaccines > 0 && <span className="badge text-bg-danger ms-2">{p.overdue_vaccines} overdue</span>}</dd>
              <dt>Vet</dt>
              <dd>{p.primary_clinic || 'Not shared with a clinic'}</dd>
            </dl>
            <Link to={`/pet/${p.pet_id}`} className="btn btn-sm btn-outline-pv">View health record →</Link>
          </section>
        ))}
      </div>

      <div className="row g-4 mt-1">
        <div className="col-md-6">
          <section className="pv-card h-100">
            <h3 className="h5">Upcoming appointments</h3>
            {visits.length === 0 && <p className="mb-0 text-muted">No appointments booked.</p>}
            <ul className="list-clean">
              {visits.map((v) => (
                <li key={v.visit_id}>
                  <strong>{fmtDateTime(v.scheduled_at)}</strong> · {v.pet_name} · {v.visit_type}
                  <div className="text-muted small">{v.reason} with {v.vet_name}, {v.clinic_name}</div>
                </li>
              ))}
            </ul>
          </section>
        </div>
        <div className="col-md-6">
          <section className="pv-card h-100">
            <h3 className="h5">Vaccines needing attention</h3>
            {vaccines.length === 0 && <p className="mb-0 text-muted">Everything is current. 🎉</p>}
            <ul className="list-clean">
              {vaccines.map((v) => (
                <li key={`${v.pet_id}-${v.vaccine_id}`}>
                  <span className={`badge me-2 ${v.due_status === 'Overdue' ? 'text-bg-danger' : 'text-bg-warning'}`}>{v.due_status}</span>
                  <strong>{v.pet_name}</strong> · {v.vaccine}
                  <div className="text-muted small">
                    Due {fmtDate(v.next_due)} ({Math.abs(daysUntil(v.next_due))} days {daysUntil(v.next_due) < 0 ? 'ago' : 'from now'})
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      <AddPetModal show={showAdd} onHide={() => setShowAdd(false)} ownerId={user.profile.owner_id}
        onSaved={() => { setShowAdd(false); load(); }} />
    </main>
  );
}

export function Kpi({ label, value, note, small }) {
  return (
    <div className="kpi">
      <div className="kpi-label">{label}</div>
      <div className={`kpi-value ${small ? 'kpi-small' : ''}`}>{value}</div>
      {note && <div className="kpi-note">{note}</div>}
    </div>
  );
}

export function StatusBadge({ status }) {
  const cls = status === 'Overweight' ? 'text-bg-warning' : status === 'Underweight' ? 'text-bg-info' : 'text-bg-success';
  const icon = status === 'Healthy' ? '✓' : '!';
  return <span className={`badge ${cls}`}>{icon} {status}</span>;
}

export { EMOJI, addDays };
