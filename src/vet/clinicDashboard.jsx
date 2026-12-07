import React from 'react';
import { Link } from 'react-router-dom';
import { db, run, fmtDate, fmtTime, money, localDate, addDays, daysUntil } from '../supabase';
import { UserContext } from '../app';
import { Kpi, StatusBadge } from '../owner/myPets';
import { BarChart, HBarChart } from '../charts';

// Clinic dashboard: the vet's summary of the clinic's patients, schedule and revenue
export function ClinicDashboard() {
  const user = React.useContext(UserContext);
  const clinicId = user.profile.clinic_id;
  const [data, setData] = React.useState(null);
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    const today = localDate();
    Promise.all([
      run(db.from('pet_health_summary').select('*')),
      run(db.from('visit_schedule').select('*').eq('clinic_id', clinicId).gte('scheduled_at', addDays(today, -182)).order('scheduled_at')),
      run(db.from('vaccination_status').select('*').neq('due_status', 'Current').order('next_due')),
    ]).then(([patients, visits, vaccines]) => setData({ patients, visits, vaccines, today }))
      .catch((e) => setError(e.message));
  }, []);

  if (error) return <main className="container py-4"><p className="text-danger">{error}</p></main>;
  if (!data) return <main className="container py-4">Loading clinic dashboard…</main>;

  const { patients, visits, vaccines, today } = data;
  const done = visits.filter((v) => v.status === 'Completed');
  const last30 = done.filter((v) => v.visit_date > addDays(today, -30));
  const upcoming = visits.filter((v) => v.status === 'Scheduled' && v.visit_date >= today);
  const next7 = upcoming.filter((v) => v.visit_date <= addDays(today, 7));
  const overweight = patients.filter((p) => p.weight_status === 'Overweight');
  const overdue = vaccines.filter((v) => v.due_status === 'Overdue');
  const noShows = visits.filter((v) => v.status === 'No-show' || v.status === 'Cancelled').length;

  // Revenue per month for the last 6 months
  const months = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i);
    months.push({ key: d.toISOString().slice(0, 7), label: d.toLocaleDateString(undefined, { month: 'short' }), value: 0 });
  }
  done.forEach((v) => { const m = months.find((x) => x.key === v.visit_date.slice(0, 7)); if (m) m.value += Number(v.cost || 0); });

  const byType = {};
  done.forEach((v) => { byType[v.visit_type] = (byType[v.visit_type] || 0) + 1; });
  const typeRows = Object.entries(byType).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);

  return (
    <main className="container py-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
        <h2 className="page-title mb-0">{user.profile.clinic.name}</h2>
        <Link to="/visit/new" className="btn btn-pv">+ Record a visit</Link>
      </div>
      <p className="text-muted">Clinic dashboard · {fmtDate(today)}</p>

      <div className="kpi-row">
        <Kpi label="Active patients" value={patients.length} note={`${overweight.length} above target weight`} />
        <Kpi label="Appointments, next 7 days" value={next7.length} note={`${upcoming.length} booked in total`} />
        <Kpi label="Visits, last 30 days" value={last30.length} note={`${money(last30.reduce((s, v) => s + Number(v.cost || 0), 0))} billed`} />
        <Kpi label="Overdue vaccinations" value={overdue.length} note={`${vaccines.length - overdue.length} more due within 30 days`} />
      </div>

      <div className="row g-4 mt-1">
        <div className="col-lg-7">
          <section className="pv-card h-100">
            <h3 className="h5">Revenue by month (USD)</h3>
            <BarChart bars={months.map((m) => ({ label: m.label, value: m.value, title: m.label }))} unit="USD" label="Clinic revenue by month, last six months" />
            <p className="small text-muted mb-0">Completed visits only. {noShows} cancelled or no-show visits in the period.</p>
          </section>
        </div>
        <div className="col-lg-5">
          <section className="pv-card h-100">
            <h3 className="h5">Completed visits by type (last 6 months)</h3>
            <HBarChart rows={typeRows} unit="visits" label="Completed visits by type" />
          </section>
        </div>
      </div>

      <div className="row g-4 mt-1">
        <div className="col-lg-4">
          <section className="pv-card h-100">
            <h3 className="h5">Next appointments</h3>
            <ul className="list-clean">
              {upcoming.slice(0, 6).map((v) => (
                <li key={v.visit_id}>
                  <strong>{fmtDate(v.visit_date)} {fmtTime(v.scheduled_at)}</strong> · <Link to={`/pet/${v.pet_id}`}>{v.pet_name}</Link>
                  <div className="small text-muted">{v.visit_type}: {v.reason} · {v.vet_name}</div>
                </li>
              ))}
            </ul>
            <Link to="/schedule" className="small">Open the calendar →</Link>
          </section>
        </div>
        <div className="col-lg-4">
          <section className="pv-card h-100">
            <h3 className="h5">Vaccines overdue or due soon</h3>
            <ul className="list-clean">
              {vaccines.slice(0, 8).map((v) => (
                <li key={`${v.pet_id}-${v.vaccine_id}`}>
                  <span className={`badge me-2 ${v.due_status === 'Overdue' ? 'text-bg-danger' : 'text-bg-warning'}`}>{v.due_status}</span>
                  <Link to={`/pet/${v.pet_id}`}>{v.pet_name}</Link> · {v.vaccine}
                  <div className="small text-muted">{fmtDate(v.next_due)} · {v.owner_name}{daysUntil(v.next_due) < 0 ? ` · ${-daysUntil(v.next_due)} days late` : ''}</div>
                </li>
              ))}
            </ul>
          </section>
        </div>
        <div className="col-lg-4">
          <section className="pv-card h-100">
            <h3 className="h5">Patients above target weight</h3>
            <ul className="list-clean">
              {overweight.sort((a, b) => b.pct_over_target - a.pct_over_target).map((p) => (
                <li key={p.pet_id} className="d-flex justify-content-between">
                  <span><Link to={`/pet/${p.pet_id}`}>{p.pet_name}</Link> <span className="small text-muted">{p.breed}</span></span>
                  <span>+{p.pct_over_target}%</span>
                </li>
              ))}
            </ul>
            {overweight.length === 0 && <StatusBadge status="Healthy" />}
          </section>
        </div>
      </div>
    </main>
  );
}
