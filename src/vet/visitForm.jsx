import React from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { db, run, localDate, addDays, fmtDate } from '../supabase';
import { UserContext } from '../app';

const TYPES = ['Wellness', 'Sick', 'Follow-up', 'Dental', 'Emergency', 'Surgery'];
const blankRx = () => ({ key: Math.random(), medication_id: '', dose: '', frequency: 'Twice daily', days: 7, refills: 0, instructions: '' });

// Book a visit, or record / complete one: writes visit, vaccination and prescription rows
export function VisitForm() {
  const { visitId } = useParams();
  const isNew = visitId === 'new';
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const user = React.useContext(UserContext);
  const clinicId = user.profile.clinic_id;

  const [patients, setPatients] = React.useState([]);
  const [vets, setVets] = React.useState([]);
  const [vaccines, setVaccines] = React.useState([]);
  const [meds, setMeds] = React.useState([]);
  const [existing, setExisting] = React.useState({ vaccinations: [], prescriptions: [] });
  const [form, setForm] = React.useState({
    pet_id: params.get('pet') || '', vet_id: String(user.profile.vet_id), date: localDate(), time: '09:00',
    visit_type: 'Wellness', reason: '', status: 'Scheduled', weight_lbs: '', temperature_f: '', diagnosis: '', cost: '',
  });
  const [given, setGiven] = React.useState({});
  const [rx, setRx] = React.useState([]);
  const [errors, setErrors] = React.useState({});
  const [error, setError] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    (async () => {
      const [p, v, va, m] = await Promise.all([
        run(db.from('clinic_patient').select('pet_id, pet(name, breed(name, species_id), owner(first_name, last_name))')
          .eq('clinic_id', clinicId).eq('status', 'Active')),
        run(db.from('veterinarian').select('vet_id, first_name, last_name, specialty').eq('clinic_id', clinicId).order('last_name')),
        run(db.from('vaccine').select('*').order('name')),
        run(db.from('medication').select('*').order('name')),
      ]);
      setPatients(p.sort((a, b) => a.pet.name.localeCompare(b.pet.name)));
      setVets(v); setVaccines(va); setMeds(m);
      if (!isNew) {
        const visit = await run(db.from('visit').select('*').eq('visit_id', visitId).single());
        const ts = visit.scheduled_at;
        setForm({
          pet_id: String(visit.pet_id), vet_id: String(visit.vet_id), date: ts.slice(0, 10), time: ts.slice(11, 16),
          visit_type: visit.visit_type, reason: visit.reason,
          status: visit.status === 'Scheduled' ? 'Completed' : visit.status,
          weight_lbs: visit.weight_lbs ?? '', temperature_f: visit.temperature_f ?? '', diagnosis: visit.diagnosis ?? '', cost: visit.cost ?? '',
        });
        const [vacc, pres] = await Promise.all([
          run(db.from('vaccination').select('*, vaccine(name)').eq('visit_id', visitId)),
          run(db.from('prescription').select('*, medication(name)').eq('visit_id', visitId)),
        ]);
        setExisting({ vaccinations: vacc, prescriptions: pres });
      }
    })().catch((e) => setError(e.message));
  }, [visitId]);

  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })); };
  const patient = patients.find((p) => String(p.pet_id) === String(form.pet_id));
  const speciesVaccines = vaccines.filter((v) => patient && v.species_id === patient.pet.breed.species_id);
  const completed = form.status === 'Completed';
  const alreadyGiven = new Set(existing.vaccinations.map((v) => v.vaccine_id));

  function validate() {
    const e = {};
    if (!form.pet_id) e.pet_id = 'Choose a patient.';
    if (!form.reason.trim()) e.reason = 'Give a reason for the visit.';
    const when = form.date;
    if (completed && when > localDate()) e.date = 'A completed visit cannot be in the future.';
    if (form.status === 'Scheduled' && when < localDate()) e.date = 'Book scheduled visits for today or later.';
    if (completed && !form.diagnosis.trim()) e.diagnosis = 'Record a diagnosis or "Healthy".';
    if (completed && form.cost === '') e.cost = 'Enter the visit cost.';
    if (form.temperature_f !== '' && (form.temperature_f < 90 || form.temperature_f > 110)) e.temperature_f = 'Between 90 and 110 °F.';
    rx.forEach((r) => { if (r.medication_id && !r.dose.trim()) e.rx = 'Each prescription needs a dose.'; });
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function save(e) {
    e.preventDefault();
    if (!validate()) return;
    setSaving(true);
    setError('');
    try {
      const row = {
        pet_id: Number(form.pet_id), vet_id: Number(form.vet_id), scheduled_at: `${form.date}T${form.time}:00`,
        visit_type: form.visit_type, reason: form.reason.trim(), status: form.status,
        weight_lbs: completed && form.weight_lbs !== '' ? Number(form.weight_lbs) : null,
        temperature_f: completed && form.temperature_f !== '' ? Number(form.temperature_f) : null,
        diagnosis: completed ? form.diagnosis.trim() : null,
        cost: completed && form.cost !== '' ? Number(form.cost) : null,
      };
      const visit = isNew
        ? await run(db.from('visit').insert(row).select().single())
        : await run(db.from('visit').update(row).eq('visit_id', visitId).select().single());

      if (completed) {
        const vaccRows = speciesVaccines.filter((v) => given[v.vaccine_id] && !alreadyGiven.has(v.vaccine_id)).map((v) => ({
          pet_id: visit.pet_id, vaccine_id: v.vaccine_id, visit_id: visit.visit_id, given_on: form.date,
          next_due: addMonths(form.date, v.booster_interval_months), lot_number: given[v.vaccine_id] === true ? null : given[v.vaccine_id],
        }));
        if (vaccRows.length) await run(db.from('vaccination').insert(vaccRows));
        const rxRows = rx.filter((r) => r.medication_id).map((r) => ({
          visit_id: visit.visit_id, medication_id: Number(r.medication_id), dose: r.dose.trim(), frequency: r.frequency,
          start_date: form.date, end_date: addDays(form.date, Math.max(0, Number(r.days) - 1)), refills: Number(r.refills) || 0,
          instructions: r.instructions.trim() || null,
        }));
        if (rxRows.length) await run(db.from('prescription').insert(rxRows));
      }
      navigate(`/pet/${visit.pet_id}`);
    } catch (err) {
      setError(err.message);
    }
    setSaving(false);
  }

  const invalid = (k) => (errors[k] ? 'is-invalid' : '');
  const fb = (k) => errors[k] && <div className="invalid-feedback">{errors[k]}</div>;

  return (
    <main className="container py-4">
      <Link to="/schedule" className="small">← Schedule</Link>
      <h2 className="page-title mt-2">{isNew ? 'Book or record a visit' : `Visit #${visitId}`}</h2>

      <form onSubmit={save} noValidate className="pv-card mt-3">
        <fieldset className="form-section mt-0 pt-0 border-0">
          <legend>Appointment</legend>
          <div className="row g-3">
            <div className="col-md-5">
              <label className="form-label" htmlFor="pet">Patient</label>
              <select id="pet" className={`form-select ${invalid('pet_id')}`} value={form.pet_id} disabled={!isNew} onChange={(e) => set('pet_id', e.target.value)}>
                <option value="">Choose a patient…</option>
                {patients.map((p) => (
                  <option key={p.pet_id} value={p.pet_id}>{p.pet.name} · {p.pet.breed.name} · {p.pet.owner.first_name} {p.pet.owner.last_name}</option>
                ))}
              </select>
              {fb('pet_id')}
            </div>
            <div className="col-md-4">
              <label className="form-label" htmlFor="vet">Veterinarian</label>
              <select id="vet" className="form-select" value={form.vet_id} onChange={(e) => set('vet_id', e.target.value)}>
                {vets.map((v) => <option key={v.vet_id} value={v.vet_id}>Dr. {v.first_name} {v.last_name} ({v.specialty})</option>)}
              </select>
            </div>
            <div className="col-md-3">
              <label className="form-label" htmlFor="type">Visit type</label>
              <select id="type" className="form-select" value={form.visit_type} onChange={(e) => set('visit_type', e.target.value)}>
                {TYPES.map((t) => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div className="col-md-3 col-6">
              <label className="form-label" htmlFor="date">Date</label>
              <input id="date" type="date" className={`form-control ${invalid('date')}`} value={form.date} onChange={(e) => set('date', e.target.value)} />
              {fb('date')}
            </div>
            <div className="col-md-2 col-6">
              <label className="form-label" htmlFor="time">Time</label>
              <input id="time" type="time" step="900" className="form-control" value={form.time} onChange={(e) => set('time', e.target.value)} />
            </div>
            <div className="col-md-7">
              <label className="form-label" htmlFor="reason">Reason</label>
              <input id="reason" className={`form-control ${invalid('reason')}`} maxLength={200} placeholder="Annual exam, limping, dental cleaning…"
                value={form.reason} onChange={(e) => set('reason', e.target.value)} />
              {fb('reason')}
            </div>
            <div className="col-12">
              <span className="form-label d-block">Status</span>
              <div className="btn-group" role="group" aria-label="Visit status">
                {['Scheduled', 'Completed', 'Cancelled', 'No-show'].map((s) => (
                  <button key={s} type="button" className={`btn btn-sm ${form.status === s ? 'btn-pv' : 'btn-outline-secondary'}`}
                    aria-pressed={form.status === s} onClick={() => set('status', s)}>{s}</button>
                ))}
              </div>
            </div>
          </div>
        </fieldset>

        {completed && (
          <>
            <fieldset className="form-section">
              <legend>Exam</legend>
              <div className="row g-3">
                <div className="col-md-3 col-6">
                  <label className="form-label" htmlFor="w">Weight (lbs)</label>
                  <input id="w" type="number" min="0.01" step="0.01" className="form-control" value={form.weight_lbs} onChange={(e) => set('weight_lbs', e.target.value)} />
                </div>
                <div className="col-md-3 col-6">
                  <label className="form-label" htmlFor="t">Temperature (°F)</label>
                  <input id="t" type="number" step="0.1" className={`form-control ${invalid('temperature_f')}`} value={form.temperature_f} onChange={(e) => set('temperature_f', e.target.value)} />
                  {fb('temperature_f')}
                </div>
                <div className="col-md-3">
                  <label className="form-label" htmlFor="cost">Cost (USD)</label>
                  <input id="cost" type="number" min="0" step="0.01" className={`form-control ${invalid('cost')}`} value={form.cost} onChange={(e) => set('cost', e.target.value)} />
                  {fb('cost')}
                </div>
                <div className="col-12">
                  <label className="form-label" htmlFor="dx">Diagnosis / findings</label>
                  <input id="dx" className={`form-control ${invalid('diagnosis')}`} maxLength={200} value={form.diagnosis} onChange={(e) => set('diagnosis', e.target.value)} />
                  {fb('diagnosis')}
                </div>
              </div>
            </fieldset>

            <fieldset className="form-section">
              <legend>Vaccines given</legend>
              {!patient && <p className="text-muted small">Choose a patient first.</p>}
              {patient && speciesVaccines.length === 0 && <p className="text-muted small">No vaccines listed for this species.</p>}
              <div className="row g-2">
                {speciesVaccines.map((v) => (
                  <div className="col-md-6" key={v.vaccine_id}>
                    <div className="vacc-option">
                      <div className="form-check mb-0">
                        <input id={`vac${v.vaccine_id}`} type="checkbox" className="form-check-input" disabled={alreadyGiven.has(v.vaccine_id)}
                          checked={alreadyGiven.has(v.vaccine_id) || !!given[v.vaccine_id]}
                          onChange={(e) => setGiven({ ...given, [v.vaccine_id]: e.target.checked ? true : undefined })} />
                        <label htmlFor={`vac${v.vaccine_id}`} className="form-check-label">
                          {v.name} {v.is_core && <span className="badge text-bg-light">core</span>}
                          <span className="small text-muted"> · next due {fmtDate(addMonths(form.date, v.booster_interval_months))}</span>
                        </label>
                      </div>
                      {given[v.vaccine_id] && !alreadyGiven.has(v.vaccine_id) && (
                        <input className="form-control form-control-sm mt-1" placeholder="Lot number (optional)" maxLength={20}
                          onChange={(e) => setGiven({ ...given, [v.vaccine_id]: e.target.value || true })} />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </fieldset>

            <fieldset className="form-section">
              <legend>Prescriptions</legend>
              {existing.prescriptions.map((p) => (
                <p key={p.medication_id} className="small mb-1">✓ {p.medication.name} {p.dose}, {p.frequency} (already saved)</p>
              ))}
              {rx.map((r) => (
                <div className="row g-2 align-items-end mb-2" key={r.key}>
                  <div className="col-md-3">
                    <label className="form-label small">Medication</label>
                    <select className="form-select form-select-sm" value={r.medication_id} onChange={(e) => setRx(rx.map((x) => (x.key === r.key ? { ...x, medication_id: e.target.value } : x)))}>
                      <option value="">Choose…</option>
                      {meds.map((m) => <option key={m.medication_id} value={m.medication_id}>{m.name} ({m.form})</option>)}
                    </select>
                  </div>
                  {[['dose', 'Dose', 'col-md-2', 'text'], ['frequency', 'How often', 'col-md-2', 'text'], ['days', 'Days', 'col-md-1', 'number'], ['refills', 'Refills', 'col-md-1', 'number'], ['instructions', 'Instructions', 'col-md-2', 'text']].map(([k, label, col, type]) => (
                    <div className={col} key={k}>
                      <label className="form-label small">{label}</label>
                      <input type={type} min="0" className="form-control form-control-sm" value={r[k]}
                        onChange={(e) => setRx(rx.map((x) => (x.key === r.key ? { ...x, [k]: e.target.value } : x)))} />
                    </div>
                  ))}
                  <div className="col-md-1">
                    <button type="button" className="btn btn-sm btn-link text-danger" onClick={() => setRx(rx.filter((x) => x.key !== r.key))}>Remove</button>
                  </div>
                </div>
              ))}
              {errors.rx && <p className="text-danger small">{errors.rx}</p>}
              <button type="button" className="btn btn-sm btn-outline-pv" onClick={() => setRx([...rx, blankRx()])}>+ Add prescription</button>
            </fieldset>
          </>
        )}

        <div className="d-flex flex-wrap gap-3 align-items-center mt-4">
          <button type="submit" className="btn btn-pv px-4" disabled={saving}>{saving ? 'Saving…' : isNew ? 'Save visit' : 'Update visit'}</button>
          <Link to="/schedule" className="btn btn-outline-secondary">Cancel</Link>
          {error && <span className="text-danger">{error}</span>}
        </div>
      </form>
    </main>
  );
}

function addMonths(iso, months) {
  const d = new Date(iso + 'T12:00:00');
  d.setMonth(d.getMonth() + months);
  return localDate(d);
}
