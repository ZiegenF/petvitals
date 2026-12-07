import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { db, run, fmtDate, fmtDateTime, money, localDate, addDays } from './supabase';
import { UserContext } from './app';
import { LineChart, BarChart } from './charts';
import { StatusBadge, EMOJI } from './owner/myPets';

// One pet's full health record. Owners and vets both use it; vets can also
// update the care goals and book a visit.
export function PetDetail() {
  const { petId } = useParams();
  const user = React.useContext(UserContext);
  const isVet = user.type === 'vet';
  const [pet, setPet] = React.useState(null);
  const [logs, setLogs] = React.useState([]);
  const [intake, setIntake] = React.useState([]);
  const [visits, setVisits] = React.useState([]);
  const [vaccines, setVaccines] = React.useState([]);
  const [rx, setRx] = React.useState([]);
  const [tab, setTab] = React.useState('visits');
  const [error, setError] = React.useState('');
  const [showTable, setShowTable] = React.useState(false);

  async function load() {
    try {
      const since = addDays(localDate(), -42);
      const [p, l, i, v, va, r] = await Promise.all([
        run(db.from('pet_health_summary').select('*').eq('pet_id', petId).maybeSingle()),
        run(db.from('vital_log').select('*').eq('pet_id', petId).gte('log_date', since).order('log_date')),
        run(db.from('daily_intake').select('day, calories').eq('pet_id', petId).gte('day', since).order('day')),
        run(db.from('visit_schedule').select('*').eq('pet_id', petId).order('scheduled_at', { ascending: false })),
        run(db.from('vaccination_status').select('*').eq('pet_id', petId).order('next_due')),
        run(db.from('prescription').select('*, medication(name, form, drug_class), visit!inner(pet_id, scheduled_at)')
          .eq('visit.pet_id', petId).order('start_date', { ascending: false })),
      ]);
      if (!p) throw new Error('Pet not found, or you do not have access to it.');
      setPet(p); setLogs(l); setIntake(i); setVisits(v); setVaccines(va); setRx(r);
    } catch (err) {
      setError(err.message);
    }
  }
  React.useEffect(() => { load(); }, [petId]);

  if (error) return <main className="container py-4"><p className="text-danger">{error}</p></main>;
  if (!pet) return <main className="container py-4">Loading…</main>;

  const weights = logs.filter((l) => l.weight_lbs != null).map((l) => ({ x: l.log_date, y: Number(l.weight_lbs) }));
  const calories = intake.filter((d) => d.calories != null).map((d) => ({
    label: new Date(d.day + 'T12:00:00').toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' }),
    title: fmtDate(d.day), value: Number(d.calories),
  }));
  const change = weights.length > 1 ? (weights[weights.length - 1].y - weights[0].y).toFixed(1) : null;
  const activeRx = rx.filter((r) => r.end_date >= localDate());

  return (
    <main className="container py-4">
      <Link to={isVet ? '/patients' : '/pets'} className="small">← {isVet ? 'Patients' : 'My Pets'}</Link>
      <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mt-2">
        <div>
          <h2 className="page-title mb-0">{EMOJI[pet.species] || '🐾'} {pet.pet_name}</h2>
          <p className="text-muted mb-0">
            {pet.breed} · {pet.sex === 'M' ? 'Male' : 'Female'} · {pet.age_years} yrs · Owner {pet.owner_name}
            {isVet && pet.owner_phone && ` (${pet.owner_phone})`} · {pet.primary_clinic || 'no clinic'}
          </p>
        </div>
        <div className="d-flex gap-2 align-items-center">
          <StatusBadge status={pet.weight_status} />
          {isVet && <Link className="btn btn-pv btn-sm" to={`/visit/new?pet=${pet.pet_id}`}>+ Book / record visit</Link>}
          {!isVet && <Link className="btn btn-pv btn-sm" to={`/log?pet=${pet.pet_id}`}>+ Log today</Link>}
        </div>
      </div>

      <div className="kpi-row mt-3">
        <div className="kpi"><div className="kpi-label">Latest weight</div><div className="kpi-value">{pet.latest_weight_lbs ?? '—'}<small> lbs</small></div>
          <div className="kpi-note">target {pet.target_weight_lbs ?? '—'}{pet.pct_over_target > 0 ? ` · +${pet.pct_over_target}%` : ''}</div></div>
        <div className="kpi"><div className="kpi-label">6-week change</div><div className="kpi-value">{change == null ? '—' : `${change > 0 ? '+' : ''}${change}`}<small> lbs</small></div>
          <div className="kpi-note">from home weigh-ins</div></div>
        <div className="kpi"><div className="kpi-label">Calories (7-day avg)</div><div className="kpi-value">{pet.avg_daily_calories_7d ?? '—'}</div>
          <div className="kpi-note">goal {pet.daily_calorie_goal ?? '—'} kcal</div></div>
        <div className="kpi"><div className="kpi-label">Next appointment</div><div className="kpi-value kpi-small">{pet.next_appointment ? fmtDateTime(pet.next_appointment) : 'None'}</div>
          <div className="kpi-note">{pet.completed_visits} past visits · {money(pet.lifetime_vet_cost)}</div></div>
      </div>

      <div className="row g-4 mt-1">
        <div className="col-lg-6">
          <section className="pv-card h-100">
            <div className="d-flex justify-content-between align-items-baseline">
              <h3 className="h5">Weight, last 6 weeks (lbs)</h3>
              <button type="button" className="btn btn-link btn-sm p-0" onClick={() => setShowTable(!showTable)}>{showTable ? 'Chart' : 'Table'}</button>
            </div>
            {weights.length === 0 && isVet ? (
              <p className="text-muted">The owner has not shared home logs with your clinic.</p>
            ) : showTable ? (
              <div className="table-scroll"><table className="table table-sm"><thead><tr><th>Date</th><th>Weight</th><th>Activity</th><th>Energy</th><th>Notes</th></tr></thead>
                <tbody>{[...logs].reverse().map((l) => <tr key={l.log_id}><td>{fmtDate(l.log_date)}</td><td>{l.weight_lbs ?? '—'}</td><td>{l.activity_minutes ?? '—'}</td><td>{l.energy_level ?? '—'}</td><td>{l.notes}</td></tr>)}</tbody></table></div>
            ) : (
              <LineChart points={weights} refValue={pet.target_weight_lbs ? Number(pet.target_weight_lbs) : null} refLabel="Target" unit="lbs" label={`${pet.pet_name}'s weight over the last six weeks`} />
            )}
          </section>
        </div>
        <div className="col-lg-6">
          <section className="pv-card h-100">
            <h3 className="h5">Calories eaten per day (kcal)</h3>
            {calories.length === 0 ? <p className="text-muted">No meals logged{isVet ? ' or shared' : ''}.</p> : (
              <BarChart bars={calories} goal={pet.daily_calorie_goal} goalLabel="Goal" unit="kcal"
                labelEvery={Math.ceil(calories.length / 7)} label={`${pet.pet_name}'s daily calories`} />
            )}
          </section>
        </div>
      </div>

      <section className="pv-card mt-4">
        <ul className="nav nav-pills mb-3">
          {[['visits', `Visits (${visits.length})`], ['vaccines', `Vaccinations (${vaccines.length})`], ['rx', `Prescriptions (${activeRx.length} active)`]]
            .concat(isVet ? [['goals', 'Care goals']] : [])
            .map(([k, label]) => (
              <li className="nav-item" key={k}>
                <button type="button" className={`nav-link ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>{label}</button>
              </li>
            ))}
        </ul>

        {tab === 'visits' && (
          <div className="table-scroll"><table className="table align-middle">
            <thead><tr><th>Date</th><th>Type</th><th>Reason</th><th>Status</th><th>Vet</th><th>Weight</th><th>Diagnosis</th><th className="text-end">Cost</th>{isVet && <th></th>}</tr></thead>
            <tbody>
              {visits.map((v) => (
                <tr key={v.visit_id}>
                  <td className="text-nowrap">{fmtDateTime(v.scheduled_at)}</td><td>{v.visit_type}</td><td>{v.reason}</td>
                  <td><span className={`badge status-${v.status.toLowerCase()}`}>{v.status}</span></td>
                  <td>{v.vet_name}<div className="small text-muted">{v.clinic_name}</div></td>
                  <td>{v.weight_lbs ?? ''}</td><td>{v.diagnosis}</td><td className="text-end">{v.cost != null ? money(v.cost) : ''}</td>
                  {isVet && <td>{v.clinic_id === user.profile.clinic_id && <Link to={`/visit/${v.visit_id}`} className="small">{v.status === 'Scheduled' ? 'Complete' : 'Edit'}</Link>}</td>}
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
        {tab === 'vaccines' && (
          <div className="table-scroll"><table className="table align-middle">
            <thead><tr><th>Vaccine</th><th>Core?</th><th>Last given</th><th>Next due</th><th>Status</th></tr></thead>
            <tbody>
              {vaccines.length === 0 && <tr><td colSpan="5" className="text-muted">No vaccinations on file.</td></tr>}
              {vaccines.map((v) => (
                <tr key={v.vaccine_id}><td>{v.vaccine}</td><td>{v.is_core ? 'Core' : 'Optional'}</td><td>{fmtDate(v.given_on)}</td><td>{fmtDate(v.next_due)}</td>
                  <td><span className={`badge ${v.due_status === 'Overdue' ? 'text-bg-danger' : v.due_status === 'Due soon' ? 'text-bg-warning' : 'text-bg-success'}`}>{v.due_status}</span></td></tr>
              ))}
            </tbody>
          </table></div>
        )}
        {tab === 'rx' && (
          <div className="table-scroll"><table className="table align-middle">
            <thead><tr><th>Medication</th><th>Dose</th><th>How often</th><th>Dates</th><th>Refills</th><th>Instructions</th></tr></thead>
            <tbody>
              {rx.length === 0 && <tr><td colSpan="6" className="text-muted">No prescriptions.</td></tr>}
              {rx.map((r) => (
                <tr key={`${r.visit_id}-${r.medication_id}`} className={r.end_date >= localDate() ? 'fw-bold' : ''}>
                  <td>{r.medication.name}<div className="small text-muted fw-normal">{r.medication.drug_class} · {r.medication.form}</div></td>
                  <td>{r.dose}</td><td>{r.frequency}</td><td className="text-nowrap">{fmtDate(r.start_date)} – {fmtDate(r.end_date)}</td><td>{r.refills}</td><td>{r.instructions}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
        {tab === 'goals' && <CareGoals petId={pet.pet_id} onSaved={load} />}
      </section>
    </main>
  );
}

function CareGoals({ petId, onSaved }) {
  const [form, setForm] = React.useState(null);
  const [msg, setMsg] = React.useState('');
  React.useEffect(() => {
    run(db.from('pet').select('target_weight_lbs, daily_calorie_goal, daily_activity_goal_min').eq('pet_id', petId).single())
      .then(setForm).catch((e) => setMsg(e.message));
  }, [petId]);
  if (!form) return <p>{msg || 'Loading…'}</p>;

  async function save(e) {
    e.preventDefault();
    try {
      await run(db.from('pet').update({
        target_weight_lbs: form.target_weight_lbs || null,
        daily_calorie_goal: form.daily_calorie_goal || null,
        daily_activity_goal_min: form.daily_activity_goal_min || null,
      }).eq('pet_id', petId));
      setMsg('✓ Goals updated. The owner will see them on their dashboard.');
      onSaved();
    } catch (err) {
      setMsg(err.message);
    }
  }
  const field = (key, label, step) => (
    <div className="col-sm-4">
      <label className="form-label" htmlFor={key}>{label}</label>
      <input id={key} type="number" min="0" step={step} className="form-control" value={form[key] ?? ''}
        onChange={(e) => { setForm({ ...form, [key]: e.target.value }); setMsg(''); }} />
    </div>
  );
  return (
    <form onSubmit={save} className="row g-3 align-items-end">
      {field('target_weight_lbs', 'Target weight (lbs)', '0.1')}
      {field('daily_calorie_goal', 'Daily calorie goal (kcal)', '10')}
      {field('daily_activity_goal_min', 'Daily activity goal (min)', '5')}
      <div className="col-12 d-flex gap-3 align-items-center">
        <button className="btn btn-pv" type="submit">Save goals</button>
        {msg && <span className={msg.startsWith('✓') ? 'text-success' : 'text-danger'}>{msg}</span>}
      </div>
    </form>
  );
}
