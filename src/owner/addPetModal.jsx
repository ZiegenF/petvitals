import React from 'react';
import Modal from 'react-bootstrap/Modal';
import { db, run, localDate } from '../supabase';

const empty = { name: '', species_id: '', breed_id: '', sex: 'F', birth_date: '', is_fixed: true,
  target_weight_lbs: '', microchip_number: '', clinic_id: '', shares_home_logs: true };

export function AddPetModal({ show, onHide, ownerId, onSaved }) {
  const [form, setForm] = React.useState(empty);
  const [species, setSpecies] = React.useState([]);
  const [breeds, setBreeds] = React.useState([]);
  const [clinics, setClinics] = React.useState([]);
  const [error, setError] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!show) return;
    Promise.all([
      run(db.from('species').select('*').order('species_id')),
      run(db.from('breed').select('*').order('name')),
      run(db.from('clinic').select('clinic_id, name, city').order('name')),
    ]).then(([s, b, c]) => { setSpecies(s); setBreeds(b); setClinics(c); }).catch((e) => setError(e.message));
  }, [show]);

  const set = (field, value) => setForm((f) => ({ ...f, [field]: value }));

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const pet = await run(db.from('pet').insert({
        owner_id: ownerId,
        breed_id: Number(form.breed_id),
        name: form.name.trim(),
        sex: form.sex,
        birth_date: form.birth_date || null,
        is_fixed: form.is_fixed,
        target_weight_lbs: form.target_weight_lbs || null,
        microchip_number: form.microchip_number || null,
      }).select().single());
      if (form.clinic_id) {
        await run(db.from('clinic_patient').insert({
          pet_id: pet.pet_id, clinic_id: Number(form.clinic_id), registered_on: localDate(),
          shares_home_logs: form.shares_home_logs,
        }));
      }
      setForm(empty);
      onSaved(pet);
    } catch (err) {
      setError(err.message);
    }
    setSaving(false);
  }

  const speciesBreeds = breeds.filter((b) => String(b.species_id) === String(form.species_id));

  return (
    <Modal show={show} onHide={onHide} centered>
      <form onSubmit={save}>
        <Modal.Header closeButton>
          <Modal.Title as="h2" className="h5">Add a pet</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <div className="row g-3">
            <div className="col-12">
              <label htmlFor="petName" className="form-label">Name</label>
              <input id="petName" className="form-control" required maxLength={40} value={form.name}
                onChange={(e) => set('name', e.target.value)} />
            </div>
            <div className="col-6">
              <label htmlFor="species" className="form-label">Species</label>
              <select id="species" className="form-select" required value={form.species_id}
                onChange={(e) => { set('species_id', e.target.value); set('breed_id', ''); }}>
                <option value="">Choose…</option>
                {species.map((s) => <option key={s.species_id} value={s.species_id}>{s.name}</option>)}
              </select>
            </div>
            <div className="col-6">
              <label htmlFor="breed" className="form-label">Breed</label>
              <select id="breed" className="form-select" required value={form.breed_id} disabled={!form.species_id}
                onChange={(e) => set('breed_id', e.target.value)}>
                <option value="">{form.species_id && !speciesBreeds.length ? 'No breeds listed' : 'Choose…'}</option>
                {speciesBreeds.map((b) => (
                  <option key={b.breed_id} value={b.breed_id}>{b.name} ({b.min_weight_lbs}–{b.max_weight_lbs} lbs)</option>
                ))}
              </select>
            </div>
            <div className="col-4">
              <label htmlFor="sex" className="form-label">Sex</label>
              <select id="sex" className="form-select" value={form.sex} onChange={(e) => set('sex', e.target.value)}>
                <option value="F">Female</option>
                <option value="M">Male</option>
              </select>
            </div>
            <div className="col-8">
              <label htmlFor="birth" className="form-label">Birth date</label>
              <input id="birth" type="date" className="form-control" max={localDate()} value={form.birth_date}
                onChange={(e) => set('birth_date', e.target.value)} />
            </div>
            <div className="col-6">
              <label htmlFor="target" className="form-label">Target weight (lbs)</label>
              <input id="target" type="number" min="0.05" step="0.05" className="form-control" value={form.target_weight_lbs}
                onChange={(e) => set('target_weight_lbs', e.target.value)} />
            </div>
            <div className="col-6">
              <label htmlFor="chip" className="form-label">Microchip #</label>
              <input id="chip" className="form-control" maxLength={15} value={form.microchip_number}
                onChange={(e) => set('microchip_number', e.target.value)} />
            </div>
            <div className="col-12">
              <div className="form-check">
                <input id="fixed" type="checkbox" className="form-check-input" checked={form.is_fixed}
                  onChange={(e) => set('is_fixed', e.target.checked)} />
                <label htmlFor="fixed" className="form-check-label">Spayed / neutered</label>
              </div>
            </div>
            <div className="col-12">
              <label htmlFor="clinic" className="form-label">Share with a vet clinic (optional)</label>
              <select id="clinic" className="form-select" value={form.clinic_id} onChange={(e) => set('clinic_id', e.target.value)}>
                <option value="">Not now</option>
                {clinics.map((c) => <option key={c.clinic_id} value={c.clinic_id}>{c.name}, {c.city}</option>)}
              </select>
              {form.clinic_id && (
                <div className="form-check mt-2">
                  <input id="share" type="checkbox" className="form-check-input" checked={form.shares_home_logs}
                    onChange={(e) => set('shares_home_logs', e.target.checked)} />
                  <label htmlFor="share" className="form-check-label">Let the clinic see my daily weight and meal logs</label>
                </div>
              )}
            </div>
          </div>
          {error && <p className="text-danger mt-3 mb-0">{error}</p>}
        </Modal.Body>
        <Modal.Footer>
          <button type="button" className="btn btn-outline-secondary" onClick={onHide}>Cancel</button>
          <button type="submit" className="btn btn-pv" disabled={saving}>{saving ? 'Saving…' : 'Save pet'}</button>
        </Modal.Footer>
      </form>
    </Modal>
  );
}
