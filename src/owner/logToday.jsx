import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { db, run, localDate } from '../supabase';
import { UserContext } from '../app';

const blankMeal = () => ({ key: Math.random(), meal: 'Breakfast', food_id: '', cups: '' });

// The owner's most common task: log today's weight, activity and meals for a pet
export function LogToday() {
  const user = React.useContext(UserContext);
  const [params] = useSearchParams();
  const [pets, setPets] = React.useState([]);
  const [foods, setFoods] = React.useState([]);
  const [petId, setPetId] = React.useState(params.get('pet') || '');
  const [date, setDate] = React.useState(localDate());
  const [weight, setWeight] = React.useState('');
  const [activity, setActivity] = React.useState('');
  const [energy, setEnergy] = React.useState(4);
  const [notes, setNotes] = React.useState('');
  const [meals, setMeals] = React.useState([blankMeal()]);
  const [logged, setLogged] = React.useState({ vital: null, feedings: [] });
  const [error, setError] = React.useState('');
  const [saved, setSaved] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    Promise.all([
      run(db.from('pet').select('pet_id, name, daily_calorie_goal, target_weight_lbs, breed(species_id)')
        .eq('owner_id', user.profile.owner_id).order('name')),
      run(db.from('food').select('*').order('brand')),
    ]).then(([p, f]) => {
      setPets(p);
      setFoods(f);
      if (!petId && p.length) setPetId(String(p[0].pet_id));
    }).catch((e) => setError(e.message));
  }, []);

  const pet = pets.find((p) => String(p.pet_id) === String(petId));
  const petFoods = foods.filter((f) => pet && f.species_id === pet.breed.species_id);

  // What has already been logged for this pet on this date
  async function loadLogged() {
    if (!petId) return;
    const [v, f] = await Promise.all([
      run(db.from('vital_log').select('*').eq('pet_id', petId).eq('log_date', date).maybeSingle()),
      run(db.from('feeding').select('*, food(brand, product, kcal_per_cup)').eq('pet_id', petId).eq('fed_on', date).order('feeding_id')),
    ]);
    setLogged({ vital: v, feedings: f });
    setWeight(v?.weight_lbs ?? '');
    setActivity(v?.activity_minutes ?? '');
    setEnergy(v?.energy_level ?? 4);
    setNotes(v?.notes ?? '');
  }
  React.useEffect(() => { loadLogged().catch((e) => setError(e.message)); }, [petId, date]);

  React.useEffect(() => {
    // Default each new meal row to the food this pet usually eats
    const usual = logged.feedings[0]?.food_id || petFoods[0]?.food_id || '';
    setMeals([{ ...blankMeal(), food_id: usual }]);
  }, [petId, foods.length, logged.feedings.length]);

  const kcal = (m) => {
    const f = foods.find((x) => String(x.food_id) === String(m.food_id));
    return f && m.cups ? Math.round(f.kcal_per_cup * m.cups) : 0;
  };
  const loggedCalories = logged.feedings.reduce((s, f) => s + f.cups * f.food.kcal_per_cup, 0);
  const newCalories = meals.reduce((s, m) => s + kcal(m), 0);
  const totalCalories = Math.round(loggedCalories + newCalories);

  function setMeal(key, field, value) {
    setMeals((ms) => ms.map((m) => (m.key === key ? { ...m, [field]: value } : m)));
    setSaved('');
  }

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (weight !== '' || activity !== '' || notes) {
        await run(db.from('vital_log').upsert({
          pet_id: Number(petId), log_date: date,
          weight_lbs: weight === '' ? null : Number(weight),
          activity_minutes: activity === '' ? null : Number(activity),
          energy_level: energy, notes: notes || null,
        }, { onConflict: 'pet_id,log_date' }));
      }
      const rows = meals.filter((m) => m.food_id && Number(m.cups) > 0)
        .map((m) => ({ pet_id: Number(petId), food_id: Number(m.food_id), fed_on: date, meal: m.meal, cups: Number(m.cups) }));
      if (rows.length) await run(db.from('feeding').insert(rows));
      await loadLogged();
      setSaved(`Saved ${pet.name}'s log for ${date === localDate() ? 'today' : date}.`);
    } catch (err) {
      setError(err.message);
    }
    setSaving(false);
  }

  async function removeFeeding(id) {
    await run(db.from('feeding').delete().eq('feeding_id', id)).catch((e) => setError(e.message));
    loadLogged();
  }

  const goal = pet?.daily_calorie_goal;

  return (
    <main className="container py-4">
      <h2 className="page-title">Log Today</h2>
      <div className="dashboard-grid mt-3">
        <section className="pv-card">
          <form onSubmit={save}>
            <div className="row g-3">
              <div className="col-sm-7">
                <label htmlFor="pet" className="form-label">Pet</label>
                <select id="pet" className="form-select" value={petId} onChange={(e) => { setPetId(e.target.value); setSaved(''); }}>
                  {pets.map((p) => <option key={p.pet_id} value={p.pet_id}>{p.name}</option>)}
                </select>
              </div>
              <div className="col-sm-5">
                <label htmlFor="date" className="form-label">Date</label>
                <input id="date" type="date" className="form-control" max={localDate()} value={date}
                  onChange={(e) => { setDate(e.target.value); setSaved(''); }} />
              </div>
            </div>

            <fieldset className="form-section">
              <legend>Vitals</legend>
              <div className="row g-3">
                <div className="col-sm-4">
                  <label htmlFor="weight" className="form-label">Weight (lbs)</label>
                  <input id="weight" type="number" min="0.01" step="0.01" className="form-control" value={weight}
                    placeholder={pet?.target_weight_lbs ? `target ${pet.target_weight_lbs}` : ''}
                    onChange={(e) => { setWeight(e.target.value); setSaved(''); }} />
                </div>
                <div className="col-sm-4">
                  <label htmlFor="activity" className="form-label">Activity (minutes)</label>
                  <input id="activity" type="number" min="0" max="600" className="form-control" value={activity}
                    onChange={(e) => { setActivity(e.target.value); setSaved(''); }} />
                </div>
                <div className="col-sm-4">
                  <span className="form-label d-block" id="energyLabel">Energy</span>
                  <div className="btn-group w-100" role="group" aria-labelledby="energyLabel">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} type="button" className={`btn btn-sm ${energy === n ? 'btn-pv' : 'btn-outline-secondary'}`}
                        aria-pressed={energy === n} onClick={() => { setEnergy(n); setSaved(''); }}>{n}</button>
                    ))}
                  </div>
                  <small className="text-muted">1 = sluggish, 5 = bouncing</small>
                </div>
                <div className="col-12">
                  <label htmlFor="notes" className="form-label">Notes</label>
                  <input id="notes" className="form-control" maxLength={200} value={notes} placeholder="Anything the vet should know?"
                    onChange={(e) => { setNotes(e.target.value); setSaved(''); }} />
                </div>
              </div>
            </fieldset>

            <fieldset className="form-section">
              <legend>Add meals</legend>
              {meals.map((m) => (
                <div className="row g-2 align-items-end mb-2" key={m.key}>
                  <div className="col-sm-3">
                    <label className="form-label small">Meal</label>
                    <select className="form-select" value={m.meal} onChange={(e) => setMeal(m.key, 'meal', e.target.value)}>
                      {['Breakfast', 'Lunch', 'Dinner', 'Snack'].map((x) => <option key={x}>{x}</option>)}
                    </select>
                  </div>
                  <div className="col-sm-5">
                    <label className="form-label small">Food</label>
                    <select className="form-select" value={m.food_id} onChange={(e) => setMeal(m.key, 'food_id', e.target.value)}>
                      <option value="">Choose…</option>
                      {petFoods.map((f) => <option key={f.food_id} value={f.food_id}>{f.brand} {f.product} ({f.kcal_per_cup} kcal/cup)</option>)}
                    </select>
                  </div>
                  <div className="col-6 col-sm-2">
                    <label className="form-label small">Cups</label>
                    <input type="number" min="0.05" max="20" step="0.05" className="form-control" value={m.cups}
                      onChange={(e) => setMeal(m.key, 'cups', e.target.value)} />
                  </div>
                  <div className="col-6 col-sm-2 text-sm-end">
                    <span className="kcal-chip">{kcal(m)} kcal</span>
                  </div>
                </div>
              ))}
              <button type="button" className="btn btn-sm btn-outline-pv" onClick={() => setMeals([...meals, { ...blankMeal(), food_id: meals[0]?.food_id || '' }])}>
                + Another meal
              </button>
            </fieldset>

            <div className="d-flex flex-wrap align-items-center gap-3 mt-4">
              <button type="submit" className="btn btn-pv px-4" disabled={!pet || saving}>{saving ? 'Saving…' : 'Save log'}</button>
              {saved && <span className="text-success">✓ {saved}</span>}
              {error && <span className="text-danger">{error}</span>}
            </div>
          </form>
        </section>

        <aside className="pv-card day-summary">
          <h3 className="h5">{pet ? (date === localDate() ? `${pet.name} today` : `${pet.name} on ${date}`) : 'Summary'}</h3>
          <div className="kpi-value">{totalCalories} <small>kcal</small></div>
          {goal && (
            <>
              <div className="meter-track my-2">
                <div className={`meter-fill ${totalCalories > goal * 1.1 ? 'meter-warn' : ''}`} style={{ width: `${Math.min(100, (totalCalories / goal) * 100)}%` }} />
              </div>
              <p className="small text-muted">Goal {goal} kcal · {goal - totalCalories >= 0 ? `${goal - totalCalories} left` : `${totalCalories - goal} over`}</p>
            </>
          )}
          <h4 className="h6 mt-3">Already logged</h4>
          {logged.vital ? (
            <p className="small mb-2">⚖️ {logged.vital.weight_lbs ?? '—'} lbs · 🏃 {logged.vital.activity_minutes ?? '—'} min · ⚡ {logged.vital.energy_level ?? '—'}/5</p>
          ) : <p className="small text-muted mb-2">No vitals yet.</p>}
          <ul className="list-clean small">
            {logged.feedings.map((f) => (
              <li key={f.feeding_id} className="d-flex justify-content-between align-items-center">
                <span>{f.meal}: {f.cups} cup {f.food.product} · {Math.round(f.cups * f.food.kcal_per_cup)} kcal</span>
                <button type="button" className="btn btn-link btn-sm text-danger p-0" onClick={() => removeFeeding(f.feeding_id)} aria-label="Remove meal">✕</button>
              </li>
            ))}
          </ul>
          {pet && <Link to={`/pet/${pet.pet_id}`} className="small">See {pet.name}'s trends →</Link>}
        </aside>
      </div>
    </main>
  );
}
