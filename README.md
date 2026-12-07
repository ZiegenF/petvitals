# PetVitals: pet health shared between owners and vet clinics

PetVitals connects what pet owners log at home (weight, meals, activity) with what their veterinary clinic records
(visits, vaccinations, prescriptions). Built as my IS 302 final project on top of the PetVitals app I started in CS 260.

- **Live app:** https://ziegenf.github.io/petvitals/
- **Case study:** https://ziegenf.github.io/petvitals/case-study/

## What's here

| Path | What it is |
|---|---|
| `sql/petvitals_final.sql` | PostgreSQL build script for Supabase: 15 tables, constraints, 16 indexes, 4 reporting views, row-level security and sample data. Rerunnable: it drops and rebuilds the `petvitals` schema in one transaction. |
| `sql/build_sql.py` | Generates the build script and its sample data (dates are relative to `CURRENT_DATE`). |
| `docs/domain-class-diagram.png` | UML Domain Class Diagram (15 classes, 2 association classes). |
| `src/` | React + Vite front end using supabase-js. Owners and veterinarians see different screens. |
| `notebook/PetVitals_Analysis.ipynb` | Colab notebook: connects with a read-only login and runs a regression of weekly weight change on calories and activity. |
| `public/case-study/` | The portfolio case study page. |

## Running it

```bash
npm install
npm run dev
```

The app talks to Supabase with the publishable key. Row-level security in the database decides what each signed-in
user can see. All people, pets, clinics and records are made-up sample data.
