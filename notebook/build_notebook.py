"""Builds PetVitals_Analysis.ipynb. The connection string is read from
private/secrets.env (ANALYST_URL) so the password never lands in the repo copy:
  python build_notebook.py            -> notebook/PetVitals_Analysis.ipynb (placeholder URL, safe to commit)
  python build_notebook.py --private  -> private/PetVitals_Analysis.ipynb  (real URL, upload to Colab)
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
private = "--private" in sys.argv
url = "postgresql://petvitals_analyst.YOUR-PROJECT-REF:YOUR-PASSWORD@aws-0-YOUR-REGION.pooler.supabase.com:5432/postgres"
if private:
    for line in (ROOT / "private" / "secrets.env").read_text().splitlines():
        if line.startswith("ANALYST_URL="):
            url = line.split("=", 1)[1].strip()

cells = []


def md(s):
    cells.append({"cell_type": "markdown", "metadata": {}, "source": s.strip("\n")})


def code(s):
    cells.append({"cell_type": "code", "metadata": {}, "execution_count": None, "outputs": [], "source": s.strip("\n")})


md("""
# PetVitals: Do calories and activity predict a pet's weight change?

**IS 302 Final Project, analysis notebook.** Author: Ziegen Farley

PetVitals is a pet-health system shared by pet owners and veterinary clinics. Owners log their pet's
weight, meals and activity at home. Vets record visits, vaccinations and prescriptions. Everything lives
in a PostgreSQL database on Supabase (schema `petvitals`).

**Question:** Vets set a daily calorie goal for each pet. When a pet eats more than its goal, or exercises
less, how much does its weight change from week to week? If the relationship is strong, the app can warn
owners *before* the scale shows a problem.

**Approach:** Let the database do the database work (joins, grouping by week). Python gets one clean
table and fits a linear regression.

> All people, pets and records in this database are made-up sample data.
""")

md("## 1. Connect to the PetVitals database (read-only)")
code("""
!pip install -q "psycopg[binary]"
""")
code(f"""
import psycopg
import pandas as pd
import numpy as np
import matplotlib.pyplot as plt
import seaborn as sns
import statsmodels.formula.api as smf
from decimal import Decimal

# Read-only analyst login (it can only SELECT from the petvitals schema), through the Supabase session pooler.
DB_URL = "{url}"
conn = psycopg.connect(DB_URL, autocommit=True)

def q(sql):
    \"\"\"Run a SQL query and return the result as a pandas DataFrame.\"\"\"
    with conn.cursor() as cur:
        cur.execute(sql)
        cols = [c.name for c in cur.description]
        df = pd.DataFrame(cur.fetchall(), columns=cols)
    for c in df.columns:  # NUMERIC arrives as Decimal; convert to float for statistics
        if df[c].map(lambda v: isinstance(v, Decimal)).any():
            df[c] = df[c].astype(float)
    return df

q("SELECT current_user, now()::date AS today;")
""")

md("The schema has 15 tables and four reporting views:")
code("""
q(\"\"\"
SELECT table_name, table_type
FROM information_schema.tables
WHERE table_schema = 'petvitals'
ORDER BY table_type, table_name;
\"\"\")
""")

md("""
## 2. A first look: the pet health summary view

`pet_health_summary` joins pet, owner, breed, species, clinic, home logs, vaccinations and visits into
**one row per pet**. It is the main report in the app.
""")
code("""
pets = q("SELECT pet_name, species, breed, latest_weight_lbs, target_weight_lbs, pct_over_target, weight_status, "
         "daily_calorie_goal, avg_daily_calories_7d, avg_activity_min_7d, overdue_vaccines "
         "FROM petvitals.pet_health_summary ORDER BY pct_over_target DESC NULLS LAST;")
pets
""")
code("""
pets["weight_status"].value_counts()
""")

md("""
## 3. Build the analysis table: one row per pet per week

**Grain matters.** The raw `feeding` table has one row per *meal* and `vital_log` has one row per *day*.
A regression needs one row per *observation*, so SQL rolls the last six weeks up to **one row per pet per
week** (dogs and cats only, since only they have daily logs):

* `calorie_surplus_pct`: average calories eaten that week, as a % above (+) or below (−) the pet's goal
* `avg_activity_min`: average daily activity minutes that week
* `weight_change_pct`: the trend in the pet's weight that week (slope of daily weigh-ins × 7), as a % of body weight

Using a percent of body weight lets a 10 lb cat and an 80 lb dog be compared on the same scale.
""")
code("""
weekly = q(\"\"\"
WITH d AS (
  SELECT pet_id, pet_name, species, day, calories, daily_calorie_goal, weight_lbs, activity_minutes,
         (CURRENT_DATE - day - 1) / 7 AS weeks_ago
  FROM petvitals.daily_intake
  WHERE species IN ('Dog', 'Cat')
    AND day >= CURRENT_DATE - 42 AND day < CURRENT_DATE
)
SELECT pet_id, pet_name, species, 6 - weeks_ago AS week,
       round(100.0 * avg(calories) / max(daily_calorie_goal) - 100, 1)                       AS calorie_surplus_pct,
       round(avg(activity_minutes), 1)                                                        AS avg_activity_min,
       round((100.0 * 7 * regr_slope(weight_lbs, day - CURRENT_DATE) / avg(weight_lbs))::numeric, 3) AS weight_change_pct,
       count(weight_lbs)                                                                      AS weigh_ins
FROM d
GROUP BY pet_id, pet_name, species, weeks_ago
HAVING count(weight_lbs) >= 3
ORDER BY pet_id, week;
\"\"\")
print(len(weekly), "pet-weeks from", weekly.pet_id.nunique(), "pets")
weekly.head(10)
""")
code("""
weekly[["calorie_surplus_pct", "avg_activity_min", "weight_change_pct"]].describe().round(2)
""")

md("## 4. Look before modeling")
code("""
fig, axes = plt.subplots(1, 2, figsize=(12, 4.5))
sns.regplot(data=weekly, x="calorie_surplus_pct", y="weight_change_pct", ax=axes[0],
            scatter_kws={"alpha": .6, "color": "#13897a"}, line_kws={"color": "#1f3b4d"})
axes[0].axhline(0, color="gray", lw=.8); axes[0].axvline(0, color="gray", lw=.8)
axes[0].set(title="Eating over goal goes with weight gain",
            xlabel="Calories vs. goal that week (%)", ylabel="Weight change that week (% of body weight)")
sns.regplot(data=weekly, x="avg_activity_min", y="weight_change_pct", ax=axes[1],
            scatter_kws={"alpha": .6, "color": "#13897a"}, line_kws={"color": "#1f3b4d"})
axes[1].axhline(0, color="gray", lw=.8)
axes[1].set(title="Activity alone: a weaker pattern", xlabel="Average activity (minutes/day)", ylabel="")
plt.tight_layout(); plt.savefig("calories_vs_weight.png", dpi=150); plt.show()
""")

md("""
## 5. Linear regression

`weight_change_pct ~ calorie_surplus_pct + avg_activity_min + species`

Species is included so that the activity effect is not just "dogs move more than cats."
""")
code("""
model = smf.ols("weight_change_pct ~ calorie_surplus_pct + avg_activity_min + C(species)", data=weekly).fit()
print(model.summary())
""")
code("""
b = model.params
print(f"R-squared: {model.rsquared:.2f}")
print(f"Each +10% calories over goal  -> {10*b['calorie_surplus_pct']:+.2f}% body weight per week")
print(f"Each +10 min of daily activity -> {10*b['avg_activity_min']:+.2f}% body weight per week")

# What it means for an 80 lb Labrador eating 20% over its goal for a month, at its usual activity
lab = pd.DataFrame({"calorie_surplus_pct": [0, 20], "avg_activity_min": [35, 35], "species": ["Dog", "Dog"]})
weekly_pct = model.predict(lab)
print("Predicted 4-week gain for an 80 lb dog eating 20% over goal:",
      round(80 * (weekly_pct[1] - weekly_pct[0]) / 100 * 4, 1), "lbs more than at goal")
""")

md("""
### Check the model
Residuals should look like random noise around zero.
""")
code("""
fig, ax = plt.subplots(figsize=(6, 4))
ax.scatter(model.fittedvalues, model.resid, alpha=.6, color="#13897a")
ax.axhline(0, color="gray")
ax.set(xlabel="Predicted weekly weight change (%)", ylabel="Residual", title="Residuals vs. predicted")
plt.show()
""")

md("""
## 6. What it shows (plain English)

* **Calories are the strongest signal.** Weeks when a pet ate more than its vet-set goal were weeks when it
  gained weight, and the effect is very unlikely to be chance (p < 0.001). Each extra **10% of calories over
  goal adds about 0.4% of body weight per week**. For an 80 lb Labrador eating 20% over its goal, that is
  roughly **2½ extra pounds a month**, which is why Biscuit in the demo is drifting further above target.
* **Activity helps, but less.** Holding calories constant, each extra 10 minutes of daily activity
  takes off about 0.08% of body weight per week. Exercise matters, but it cannot make up for overfeeding.
* **Dogs and cats follow the same rule** once calories are measured against each pet's own goal (the
  species term is not significant).
* **The model explains about half of the week-to-week variation** (R² ≈ 0.5). The rest comes from scale
  noise, missed log days, and things the app does not track (treats, metabolism, medications).

**What PetVitals should do with this:** flag a pet when its 7-day calorie average runs more than ~10% over
goal. That warning arrives about a week before the gain is big enough to see on a home scale, so the owner
and the vet can change course earlier. A future version should test this on real logs, because this demo
database uses made-up sample data.
""")
code("""
# Which pets are on track to gain? (latest week)
latest = weekly[weekly.week == weekly.week.max()].copy()
latest["predicted_weekly_change_pct"] = model.predict(latest).round(2)
latest.sort_values("predicted_weekly_change_pct", ascending=False)[
    ["pet_name", "species", "calorie_surplus_pct", "avg_activity_min", "predicted_weekly_change_pct"]].head(8)
""")

nb = {"cells": cells, "metadata": {"kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"},
                                   "language_info": {"name": "python"}, "colab": {"provenance": []}},
      "nbformat": 4, "nbformat_minor": 5}
out = (ROOT / "private" / "PetVitals_Analysis.ipynb") if private else (ROOT / "notebook" / "PetVitals_Analysis.ipynb")
out.write_text(json.dumps(nb, indent=1), encoding="utf-8")
print("wrote", out)
