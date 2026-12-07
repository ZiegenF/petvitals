import React from 'react';

export function About() {
  return (
    <main className="container py-4">
      <section className="pv-card">
        <div className="about-row">
          <img src={`${import.meta.env.BASE_URL}pet.jpg`} alt="A dog and a cat resting together" />
          <div className="about-text">
            <h2>About PetVitals</h2>
            <p>
              PetVitals began as a fitness tracker for pets: owners log weight, meals and activity, and watch the
              trend. This version connects those home logs to the veterinary clinic. Vets see a patient's daily
              weight and calorie trend, vaccination status and visit history in one place, and owners see what the
              vet recorded and when the next shot is due.
            </p>
            <p>
              It runs on a PostgreSQL database in Supabase with row-level security, so an owner only ever sees their
              own pets and a vet only sees the patients registered at their clinic. All people, pets and clinics in
              this demo are made up.
            </p>
            <p className="mb-0">
              <a className="github-callout" href="/petvitals/case-study/">Read the case study →</a>
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
