import React from 'react';
import { Link } from 'react-router-dom';
import { db, run, fmtDate } from '../supabase';
import { StatusBadge, EMOJI } from '../owner/myPets';

// The clinic's patients, grouped by species, with the flags a vet scans for
export function Patients() {
  const [rows, setRows] = React.useState(null);
  const [search, setSearch] = React.useState('');
  const [flag, setFlag] = React.useState('all');
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    run(db.from('pet_health_summary').select('*').order('species').order('pet_name'))
      .then(setRows).catch((e) => setError(e.message));
  }, []);

  if (!rows) return <main className="container py-4">{error ? <p className="text-danger">{error}</p> : 'Loading patients…'}</main>;

  const s = search.trim().toLowerCase();
  const shown = rows.filter((r) =>
    (!s || [r.pet_name, r.owner_name, r.breed].some((x) => x?.toLowerCase().includes(s))) &&
    (flag === 'all' || (flag === 'overweight' && r.weight_status === 'Overweight') || (flag === 'overdue' && r.overdue_vaccines > 0)));
  const groups = {};
  shown.forEach((r) => { (groups[r.species] ||= []).push(r); });

  return (
    <main className="container py-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h2 className="page-title mb-0">Patients <span className="text-muted fs-5">({rows.length})</span></h2>
        <div className="d-flex flex-wrap gap-2">
          <input type="search" className="form-control form-control-sm" style={{ width: 220 }} placeholder="Search pet, owner or breed"
            aria-label="Search patients" value={search} onChange={(e) => setSearch(e.target.value)} />
          <select className="form-select form-select-sm w-auto" aria-label="Filter" value={flag} onChange={(e) => setFlag(e.target.value)}>
            <option value="all">All patients</option>
            <option value="overweight">Above target weight</option>
            <option value="overdue">Overdue vaccines</option>
          </select>
        </div>
      </div>

      {Object.entries(groups).map(([species, pets]) => (
        <section key={species} className="pv-card mb-4">
          <h3 className="h5">{EMOJI[species] || '🐾'} {species} <span className="text-muted fw-normal">· {pets.length}</span></h3>
          <div className="table-scroll">
            <table className="table align-middle mb-0">
              <thead>
                <tr><th>Patient</th><th>Owner</th><th>Age</th><th>Weight / target</th><th>Status</th><th>Vaccines</th><th>Last visit</th><th>Next appt.</th></tr>
              </thead>
              <tbody>
                {pets.map((p) => (
                  <tr key={p.pet_id}>
                    <td><Link to={`/pet/${p.pet_id}`} className="fw-bold">{p.pet_name}</Link><div className="small text-muted">{p.breed}</div></td>
                    <td>{p.owner_name}<div className="small text-muted">{p.owner_phone}</div></td>
                    <td>{p.age_years}</td>
                    <td className="text-nowrap">{p.latest_weight_lbs ?? '—'} / {p.target_weight_lbs ?? '—'} lbs
                      {p.pct_over_target > 0 && <div className="small text-warn">+{p.pct_over_target}%</div>}</td>
                    <td><StatusBadge status={p.weight_status} /></td>
                    <td>{p.overdue_vaccines > 0 ? <span className="badge text-bg-danger">{p.overdue_vaccines} overdue</span>
                      : p.next_vaccine_due ? <span className="small">due {fmtDate(p.next_vaccine_due)}</span> : <span className="small text-muted">none on file</span>}</td>
                    <td className="small">{p.last_visit ? fmtDate(p.last_visit) : '—'}</td>
                    <td className="small">{p.next_appointment ? fmtDate(p.next_appointment) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      {shown.length === 0 && <p className="text-muted">No patients match.</p>}
    </main>
  );
}
