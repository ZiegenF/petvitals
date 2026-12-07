import React from 'react';
import { Link } from 'react-router-dom';
import Modal from 'react-bootstrap/Modal';
import { db, run, fmtDateTime, fmtTime, localDate, money } from '../supabase';
import { UserContext } from '../app';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// Month calendar of the clinic's appointments: the vet's most-used view
export function Schedule() {
  const user = React.useContext(UserContext);
  const clinicId = user.profile.clinic_id;
  const [month, setMonth] = React.useState(() => { const d = new Date(); d.setDate(1); return d; });
  const [visits, setVisits] = React.useState([]);
  const [vets, setVets] = React.useState([]);
  const [vetFilter, setVetFilter] = React.useState('all');
  const [selected, setSelected] = React.useState(null);
  const [error, setError] = React.useState('');

  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const gridStart = new Date(first); gridStart.setDate(1 - first.getDay());
  const days = Array.from({ length: 42 }, (_, i) => { const d = new Date(gridStart); d.setDate(gridStart.getDate() + i); return d; });
  const from = localDate(days[0]);
  const to = localDate(days[41]);

  React.useEffect(() => {
    run(db.from('veterinarian').select('vet_id, first_name, last_name').eq('clinic_id', clinicId).order('last_name'))
      .then(setVets).catch((e) => setError(e.message));
  }, []);

  React.useEffect(() => {
    run(db.from('visit_schedule').select('*').eq('clinic_id', clinicId)
      .gte('scheduled_at', from).lte('scheduled_at', to + 'T23:59:59').order('scheduled_at'))
      .then(setVisits).catch((e) => setError(e.message));
  }, [from, to]);

  const shown = visits.filter((v) => vetFilter === 'all' || String(v.vet_id) === vetFilter);
  const byDay = {};
  shown.forEach((v) => { (byDay[v.visit_date] ||= []).push(v); });
  const today = localDate();

  function shift(n) {
    const d = new Date(month); d.setMonth(d.getMonth() + n); setMonth(d);
  }

  return (
    <main className="container py-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h2 className="page-title mb-0">Schedule</h2>
        <div className="d-flex flex-wrap gap-2 align-items-center">
          <select className="form-select form-select-sm w-auto" aria-label="Filter by veterinarian" value={vetFilter}
            onChange={(e) => setVetFilter(e.target.value)}>
            <option value="all">All vets</option>
            {vets.map((v) => <option key={v.vet_id} value={v.vet_id}>Dr. {v.first_name} {v.last_name}</option>)}
          </select>
          <div className="btn-group btn-group-sm">
            <button type="button" className="btn btn-outline-pv" onClick={() => shift(-1)} aria-label="Previous month">‹</button>
            <button type="button" className="btn btn-outline-pv" onClick={() => { const d = new Date(); d.setDate(1); setMonth(d); }}>Today</button>
            <button type="button" className="btn btn-outline-pv" onClick={() => shift(1)} aria-label="Next month">›</button>
          </div>
          <Link to="/visit/new" className="btn btn-pv btn-sm">+ Book visit</Link>
        </div>
      </div>
      {error && <p className="text-danger">{error}</p>}

      <section className="pv-card p-2 p-md-3">
        <h3 className="h5 text-center mb-3">{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h3>
        <div className="cal-legend small mb-2">
          <span><i className="cal-dot status-scheduled" /> Scheduled</span>
          <span><i className="cal-dot status-completed" /> Completed</span>
          <span><i className="cal-dot status-cancelled" /> Cancelled / no-show</span>
        </div>
        <div className="calendar">
          {WEEKDAYS.map((d) => <div key={d} className="cal-head">{d}</div>)}
          {days.map((d) => {
            const iso = localDate(d);
            const items = byDay[iso] || [];
            return (
              <div key={iso} className={`cal-day ${d.getMonth() !== month.getMonth() ? 'cal-out' : ''} ${iso === today ? 'cal-today' : ''}`}>
                <div className="cal-num">{d.getDate()}</div>
                {items.map((v) => (
                  <button key={v.visit_id} type="button" onClick={() => setSelected(v)}
                    className={`cal-chip status-${v.status === 'No-show' ? 'cancelled' : v.status.toLowerCase()}`}
                    title={`${fmtTime(v.scheduled_at)} ${v.pet_name} (${v.visit_type}) with ${v.vet_name}`}>
                    <span className="cal-time">{fmtTime(v.scheduled_at)}</span> {v.pet_name}
                    <span className="cal-type"> · {v.visit_type}</span>
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      </section>

      <Modal show={!!selected} onHide={() => setSelected(null)} centered>
        {selected && (
          <>
            <Modal.Header closeButton>
              <Modal.Title as="h2" className="h5">{selected.pet_name} · {selected.visit_type}</Modal.Title>
            </Modal.Header>
            <Modal.Body>
              <dl className="pet-stats mb-0">
                <dt>When</dt><dd>{fmtDateTime(selected.scheduled_at)}</dd>
                <dt>Status</dt><dd><span className={`badge status-${selected.status.toLowerCase()}`}>{selected.status}</span></dd>
                <dt>Reason</dt><dd>{selected.reason}</dd>
                <dt>Patient</dt><dd>{selected.breed} ({selected.species})</dd>
                <dt>Owner</dt><dd>{selected.owner_name} · {selected.owner_phone}</dd>
                <dt>Vet</dt><dd>{selected.vet_name}</dd>
                {selected.diagnosis && <><dt>Diagnosis</dt><dd>{selected.diagnosis}</dd></>}
                {selected.cost != null && <><dt>Cost</dt><dd>{money(selected.cost)}</dd></>}
              </dl>
            </Modal.Body>
            <Modal.Footer>
              <Link to={`/pet/${selected.pet_id}`} className="btn btn-outline-pv">Health record</Link>
              <Link to={`/visit/${selected.visit_id}`} className="btn btn-pv">{selected.status === 'Scheduled' ? 'Start / complete visit' : 'Edit visit'}</Link>
            </Modal.Footer>
          </>
        )}
      </Modal>
    </main>
  );
}
