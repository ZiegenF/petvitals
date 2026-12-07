"""Generates petvitals_final.sql: schema, sample data, indexes, views, and security.

Sample data is made up. Dates are written relative to CURRENT_DATE so the demo
(upcoming appointments, overdue vaccines, the last 6 weeks of logs) stays current
no matter when the script is run.

Run:  python build_sql.py   (writes petvitals_final.sql next to this file)
"""
import math
import random
from pathlib import Path

random.seed(302)
OUT = Path(__file__).with_name("petvitals_final.sql")


def q(v):
    """SQL literal."""
    if v is None:
        return "NULL"
    if isinstance(v, bool):
        return "TRUE" if v else "FALSE"
    if isinstance(v, (int, float)):
        return str(v)
    if isinstance(v, Raw):
        return v.s
    return "'" + str(v).replace("'", "''") + "'"


class Raw:
    def __init__(self, s):
        self.s = s


def d(offset):
    """A date `offset` days from today."""
    if offset == 0:
        return Raw("CURRENT_DATE")
    return Raw(f"CURRENT_DATE {'+' if offset > 0 else '-'} {abs(offset)}")


def ts(offset, hhmm):
    return Raw(f"(CURRENT_DATE {'+' if offset >= 0 else '-'} {abs(offset)}) + TIME '{hhmm}'")


def insert(table, cols, rows, per_line=1):
    out = [f"INSERT INTO {table} ({', '.join(cols)}) VALUES"]
    lines = []
    for i in range(0, len(rows), per_line):
        chunk = rows[i:i + per_line]
        lines.append("  " + ", ".join("(" + ", ".join(q(v) for v in r) + ")" for r in chunk))
    out.append(",\n".join(lines) + ";\n")
    return "\n".join(out)


# --------------------------------------------------------------------------
# Reference data
# --------------------------------------------------------------------------
species = [  # name, category, typical lifespan (years)
    ("Dog", "Mammal", 12), ("Cat", "Mammal", 15), ("Rabbit", "Mammal", 9),
    ("Guinea Pig", "Mammal", 6), ("Ferret", "Mammal", 8), ("Cockatiel", "Bird", 18),
    ("Bearded Dragon", "Reptile", 12), ("Hamster", "Mammal", 3), ("Tortoise", "Reptile", 60),
    ("Parakeet", "Bird", 8),
]
SP = {name: i + 1 for i, (name, _, _) in enumerate(species)}

breeds = [  # species, name, min lbs, max lbs, life expectancy
    ("Dog", "Labrador Retriever", 55, 80, 11), ("Dog", "Golden Retriever", 55, 75, 11),
    ("Dog", "German Shepherd", 50, 90, 10), ("Dog", "Beagle", 20, 30, 13),
    ("Dog", "Dachshund", 16, 32, 14), ("Dog", "Boxer", 50, 80, 10),
    ("Dog", "Standard Poodle", 40, 70, 13), ("Dog", "French Bulldog", 16, 28, 11),
    ("Dog", "Border Collie", 30, 55, 13), ("Dog", "Mixed Breed", 10, 90, 13),
    ("Cat", "Domestic Shorthair", 8, 12, 15), ("Cat", "Maine Coon", 10, 25, 13),
    ("Cat", "Siamese", 6, 12, 15), ("Cat", "Ragdoll", 10, 20, 15), ("Cat", "Persian", 7, 12, 14),
    ("Rabbit", "Holland Lop", 2, 4, 9), ("Rabbit", "Mini Rex", 3.5, 4.5, 9),
    ("Guinea Pig", "American Guinea Pig", 1.5, 2.6, 6), ("Ferret", "Standard Ferret", 1, 4.5, 8),
    ("Cockatiel", "Gray Cockatiel", 0.18, 0.26, 18), ("Bearded Dragon", "Central Bearded Dragon", 0.6, 1.1, 12),
]
BR = {name: i + 1 for i, (_, name, _, _, _) in enumerate(breeds)}
BREED_SPECIES = {name: sp for sp, name, _, _, _ in breeds}

owners = [  # first, last, email, phone, city, joined (days ago)
    ("Jordan", "Reyes", "owner@petvitals.example", "801-555-0101", "Provo", 420),
    ("Maya", "Chen", "maya.chen@example.com", "801-555-0102", "Orem", 380),
    ("Eli", "Thompson", "eli.thompson@example.com", "801-555-0103", "Provo", 365),
    ("Priya", "Natarajan", "priya.n@example.com", "385-555-0104", "Lehi", 300),
    ("Sam", "Okafor", "sam.okafor@example.com", "385-555-0105", "American Fork", 290),
    ("Hannah", "Larsen", "hannah.larsen@example.com", "801-555-0106", "Springville", 260),
    ("Diego", "Morales", "diego.morales@example.com", "801-555-0107", "Spanish Fork", 240),
    ("Grace", "Kim", "grace.kim@example.com", "385-555-0108", "Pleasant Grove", 210),
    ("Tyler", "Brooks", "tyler.brooks@example.com", "801-555-0109", "Orem", 180),
    ("Aisha", "Rahman", "aisha.rahman@example.com", "801-555-0110", "Provo", 150),
    ("Ben", "Whitaker", "ben.whitaker@example.com", "385-555-0111", "Payson", 120),
    ("Lucia", "Ferreira", "lucia.ferreira@example.com", "801-555-0112", "Lindon", 90),
    ("Noah", "Petersen", "noah.petersen@example.com", "385-555-0113", "Saratoga Springs", 60),
    ("Zoe", "Alvarez", "zoe.alvarez@example.com", "801-555-0114", "Provo", 30),
]

clinics = [  # name, street, city, phone
    ("Bluebell Animal Hospital", "1450 N University Ave", "Provo", "801-555-0201"),
    ("Canyon Creek Veterinary", "820 S State St", "Orem", "801-555-0202"),
    ("Harbor Lane Pet Clinic", "310 W Main St", "Lehi", "385-555-0203"),
    ("Juniper Ridge Vet Center", "95 E Center St", "American Fork", "801-555-0204"),
    ("Willow Bend Animal Care", "640 N Main St", "Springville", "801-555-0205"),
    ("Red Rock Pet Hospital", "1200 E 400 S", "Spanish Fork", "801-555-0206"),
    ("Aspen Grove Veterinary", "275 S 100 E", "Pleasant Grove", "385-555-0207"),
    ("Small Wonders Exotic Vets", "88 W 1600 N", "Orem", "801-555-0208"),
    ("Timber Trail Animal Clinic", "510 S 500 W", "Payson", "801-555-0209"),
    ("Lakeview Companion Care", "2300 N Redwood Rd", "Saratoga Springs", "385-555-0210"),
]

vets = [  # clinic #, first, last, email, license, specialty
    (1, "Avery", "Brooks", "vet@petvitals.example", "UT-DVM-10421", "General Practice"),
    (1, "Marcus", "Hale", "marcus.hale@example.com", "UT-DVM-10877", "Internal Medicine"),
    (1, "Ivy", "Santos", "ivy.santos@example.com", "UT-DVM-11290", "Dentistry"),
    (2, "Rachel", "Nguyen", "rachel.nguyen@example.com", "UT-DVM-10133", "General Practice"),
    (2, "Owen", "Fischer", "owen.fischer@example.com", "UT-DVM-11502", "Surgery"),
    (3, "Leah", "Patel", "leah.patel@example.com", "UT-DVM-10655", "General Practice"),
    (4, "Caleb", "Ward", "caleb.ward@example.com", "UT-DVM-10990", "General Practice"),
    (5, "Nora", "Jensen", "nora.jensen@example.com", "UT-DVM-11034", "Dermatology"),
    (6, "Victor", "Ramos", "victor.ramos@example.com", "UT-DVM-10318", "Emergency & Critical Care"),
    (7, "Emma", "Clarke", "emma.clarke@example.com", "UT-DVM-11777", "General Practice"),
    (8, "Felix", "Duarte", "felix.duarte@example.com", "UT-DVM-10512", "Exotic Animal Medicine"),
    (9, "Claire", "Holm", "claire.holm@example.com", "UT-DVM-11145", "General Practice"),
    (10, "Isaac", "Morgan", "isaac.morgan@example.com", "UT-DVM-10769", "General Practice"),
    (8, "Ruth", "Kagame", "ruth.kagame@example.com", "UT-DVM-11963", "Avian Medicine"),
]
CLINIC_VETS = {}
for i, v in enumerate(vets):
    CLINIC_VETS.setdefault(v[0], []).append(i + 1)

foods = [  # brand, product, species, kcal per cup
    ("Trailhead", "Adult Chicken & Rice", "Dog", 380), ("Trailhead", "Healthy Weight", "Dog", 310),
    ("Summit Paws", "Large Breed Adult", "Dog", 350), ("Summit Paws", "Small Bites", "Dog", 400),
    ("Meadowbrook", "Grain-Free Salmon", "Dog", 420), ("Homestyle", "Lamb & Oatmeal", "Dog", 370),
    ("Kitty Kitchen", "Indoor Adult", "Cat", 380), ("Kitty Kitchen", "Weight Care", "Cat", 330),
    ("Prairie Cat", "Chicken Recipe", "Cat", 450), ("Prairie Cat", "Senior Formula", "Cat", 400),
    ("Hay Day", "Timothy Pellets", "Rabbit", 270), ("Ferret Feast", "Adult Ferret Diet", "Ferret", 500),
]
FOODS_FOR = {}
for i, f in enumerate(foods):
    FOODS_FOR.setdefault(f[2], []).append(i + 1)

vaccines = [  # species, name, interval months, core
    ("Dog", "Rabies (Canine)", 36, True), ("Dog", "DHPP", 36, True), ("Dog", "Bordetella", 12, False),
    ("Dog", "Leptospirosis", 12, False), ("Dog", "Canine Influenza", 12, False), ("Dog", "Lyme Disease", 12, False),
    ("Cat", "Rabies (Feline)", 12, True), ("Cat", "FVRCP", 36, True), ("Cat", "FeLV", 12, False),
    ("Rabbit", "RHDV2", 12, True), ("Ferret", "Ferret Distemper", 12, True), ("Ferret", "Rabies (Ferret)", 12, True),
]
VACC_FOR = {}
for i, v in enumerate(vaccines):
    VACC_FOR.setdefault(v[0], []).append(i + 1)

medications = [  # name, drug class, form, unit
    ("Carprofen", "NSAID pain reliever", "Tablet", "mg"), ("Oclacitinib", "Anti-itch (JAK inhibitor)", "Tablet", "mg"),
    ("Amoxicillin-Clavulanate", "Antibiotic", "Tablet", "mg"), ("Gabapentin", "Pain / anxiety", "Capsule", "mg"),
    ("Sarolaner Combo", "Flea, tick & heartworm", "Chewable", "chew"), ("Selamectin", "Parasite preventive", "Topical", "mL"),
    ("Metronidazole", "Antibiotic / GI", "Tablet", "mg"), ("Prednisolone", "Corticosteroid", "Liquid", "mL"),
    ("Maropitant", "Anti-nausea", "Tablet", "mg"), ("Meloxicam", "NSAID pain reliever", "Liquid", "mL"),
    ("Methimazole", "Thyroid medication", "Tablet", "mg"), ("Enrofloxacin", "Antibiotic", "Tablet", "mg"),
]

# --------------------------------------------------------------------------
# Pets: owner #, name, breed, sex, birth (years ago), fixed, start weight, microchip
# intake = calories eaten / calorie goal (hidden habit that drives weight change)
# activity = typical daily activity minutes
# --------------------------------------------------------------------------
pets = [
    (1, "Biscuit", "Labrador Retriever", "M", 6.2, True, 82.0, "985112004501", 1.18, 35),
    (1, "Miso", "Domestic Shorthair", "F", 4.1, True, 11.2, "985112004502", 1.08, 12),
    (1, "Clover", "Holland Lop", "F", 2.3, True, 3.4, None, None, None),
    (2, "Luna", "Border Collie", "F", 3.5, True, 41.0, "985112004504", 0.97, 85),
    (2, "Pepper", "Siamese", "M", 8.0, True, 10.1, "985112004505", 0.92, 15),
    (3, "Tank", "Boxer", "M", 5.0, False, 74.0, "985112004506", 1.05, 50),
    (4, "Nala", "Golden Retriever", "F", 2.0, True, 63.0, "985112004507", 1.00, 70),
    (4, "Kiwi", "Gray Cockatiel", "M", 6.0, False, 0.21, None, None, None),
    (5, "Rocco", "German Shepherd", "M", 7.5, True, 88.0, "985112004509", 1.12, 40),
    (5, "Olive", "Maine Coon", "F", 3.0, True, 16.5, "985112004510", 1.02, 18),
    (6, "Peanut", "Dachshund", "M", 9.0, True, 27.5, "985112004511", 1.22, 20),
    (6, "Bun", "Mini Rex", "M", 1.5, True, 4.1, None, None, None),
    (7, "Sasha", "Ragdoll", "F", 5.5, True, 15.8, "985112004513", 1.10, 10),
    (7, "Moose", "Mixed Breed", "M", 4.0, True, 52.0, "985112004514", 0.88, 60),
    (8, "Daisy", "Beagle", "F", 6.0, True, 31.0, "985112004515", 1.15, 30),
    (9, "Gus", "French Bulldog", "M", 3.0, True, 26.0, "985112004516", 1.03, 25),
    (9, "Pip", "Standard Ferret", "F", 2.5, True, 1.9, None, None, None),
    (10, "Coco", "Persian", "F", 10.0, True, 9.8, "985112004518", 0.95, 8),
    (11, "Ranger", "Labrador Retriever", "M", 1.5, False, 64.0, "985112004519", 1.06, 75),
    (11, "Mochi", "Domestic Shorthair", "M", 12.0, True, 8.6, "985112004520", 0.90, 6),
    (12, "Willow", "Standard Poodle", "F", 4.5, True, 52.0, "985112004521", 0.99, 55),
    (12, "Spike", "Central Bearded Dragon", "M", 3.0, False, 0.95, None, None, None),
    (13, "Bear", "Golden Retriever", "M", 9.5, True, 79.0, "985112004523", 1.14, 25),
    (14, "Hazel", "American Guinea Pig", "F", 1.0, True, 2.1, None, None, None),
]

# Clinic registrations: pet # -> list of (clinic, days registered ago, shares home logs)
registrations = {
    1: [(1, 400, True), (6, 200, True)], 2: [(1, 400, True)], 3: [(1, 380, True), (8, 300, False)],
    4: [(2, 360, True)], 5: [(2, 360, True), (1, 90, True)], 6: [(1, 350, True)],
    7: [(3, 290, True)], 8: [(8, 280, True)], 9: [(4, 280, True), (6, 40, True)],
    10: [(4, 270, False)], 11: [(5, 250, True), (1, 30, True)], 12: [(8, 240, True)],
    13: [(6, 230, True)], 14: [(6, 230, True)], 15: [(7, 200, True), (1, 60, True)],
    16: [(2, 170, True)], 17: [(8, 160, True)], 18: [(1, 140, True)],
    19: [(9, 115, True)], 20: [(9, 115, False)], 21: [(2, 85, True)],
    22: [(8, 80, True)], 23: [(10, 55, True), (1, 20, True)], 24: [(8, 25, True)],
}

DAYS = 42  # days of home logs (ends yesterday)


def calorie_goal(species_name, weight_lbs, fixed):
    kg = weight_lbs / 2.2046
    rer = 70 * kg ** 0.75
    factor = (1.5 if fixed else 1.7) if species_name == "Dog" else (1.1 if fixed else 1.3)
    return int(round(rer * factor / 10.0) * 10)


pet_rows, vital_rows, feeding_rows = [], [], []
pet_weights = {}  # pet # -> {day offset: weight}
pet_info = {}
for pid, (own, name, breed, sex, age, fixed, w0, chip, intake, activity) in enumerate(pets, start=1):
    sp = BREED_SPECIES[breed]
    lo, hi = next((b[2], b[3]) for b in breeds if b[1] == breed)
    target = round(min(max(w0 * random.uniform(0.86, 0.97), lo), hi), 1) if w0 > 5 else round(w0, 2)
    target = {1: 74.0}.get(pid, target)  # Biscuit the lab is the demo's overweight dog
    goal = calorie_goal(sp, target, fixed) if sp in ("Dog", "Cat") else None
    act_goal = {"Dog": 60, "Cat": 15}.get(sp)
    birth = d(-int(age * 365))
    pet_rows.append((own, BR[breed], name, sex, birth, fixed, target, goal, act_goal, chip))
    pet_info[pid] = dict(sp=sp, w0=w0, name=name, target=target, goal=goal)

    weights = {}
    if sp in ("Dog", "Cat"):
        w = w0
        burn_per_min = 0.10 if sp == "Dog" else 0.08
        base_act = 30 if sp == "Dog" else 10
        foods_avail = FOODS_FOR[sp]
        food_id = random.choice(foods_avail)
        if intake < 1.0 and sp == "Dog":
            food_id = 2
        if intake < 1.0 and sp == "Cat":
            food_id = 8
        kcal_cup = foods[food_id - 1][3]
        for off in range(-DAYS, 0):
            maint = calorie_goal(sp, w, fixed)
            cal_target = goal * intake * random.uniform(0.93, 1.07)
            cups_each = max(0.1, round(cal_target / 2 / kcal_cup / 0.05) * 0.05)
            day_cal = 0
            for meal in ("Breakfast", "Dinner"):
                cups = round(cups_each * random.uniform(0.9, 1.1) / 0.05) * 0.05
                cups = round(max(cups, 0.1), 2)
                day_cal += cups * kcal_cup
                feeding_rows.append((pid, food_id, d(off), meal, cups))
            if random.random() < 0.18:  # occasional treat / snack
                cups = 0.1 if sp == "Cat" else round(random.choice([0.15, 0.2, 0.25]), 2)
                day_cal += cups * kcal_cup
                feeding_rows.append((pid, food_id, d(off), "Snack", cups))
            act = max(0, int(random.gauss(activity, activity * 0.25)))
            burn = (act - base_act) * burn_per_min * (w / 2.2046)
            w += (day_cal - maint - burn) / 3500.0
            weights[off] = w
            if random.random() < 0.88:  # owners skip some days
                logged = round(w * random.uniform(0.996, 1.004), 1)
                energy = max(1, min(5, int(round(random.gauss(4 if act >= activity else 3, 0.7)))))
                note = None
                if random.random() < 0.06:
                    note = random.choice(["Ate slowly", "Extra long walk", "Seemed tired", "Played fetch",
                                          "Vomited once after breakfast", "Very playful today"])
                vital_rows.append((pid, d(off), logged, act, energy, note))
        # Today's breakfast is already in (no random draws, so the history above is unchanged)
        feeding_rows.append((pid, food_id, d(0), "Breakfast", round(max(cups_each, 0.1), 2)))
    else:
        w = w0
        for off in range(-DAYS, 0, 7):
            w = w * random.uniform(0.985, 1.015)
            weights[off] = w
            vital_rows.append((pid, d(off), round(w, 2), random.randint(20, 90), random.randint(3, 5), None))
        if sp in FOODS_FOR:
            food_id = FOODS_FOR[sp][0]
            for off in range(-14, 0):
                feeding_rows.append((pid, food_id, d(off), "Breakfast", 0.25 if sp == "Rabbit" else 0.2))
    pet_weights[pid] = weights


def weight_on(pid, off):
    ws = pet_weights[pid]
    if off in ws:
        return round(ws[off], 1 if pet_info[pid]["w0"] > 5 else 2)
    w0 = pet_info[pid]["w0"]
    return round(w0 * random.uniform(0.95, 1.0), 1 if w0 > 5 else 2)


# --------------------------------------------------------------------------
# Visits, vaccinations, prescriptions
# --------------------------------------------------------------------------
visit_rows, vacc_rows, rx_rows = [], [], []
COST = {"Wellness": (65, 95), "Sick": (95, 185), "Follow-up": (45, 70), "Dental": (350, 620),
        "Emergency": (420, 1250), "Surgery": (850, 2400)}
times = ["08:30", "09:00", "09:30", "10:00", "10:30", "11:00", "13:00", "13:30", "14:00", "14:30", "15:00", "15:30", "16:00"]


def add_visit(pid, clinic, off, vtype, reason, diagnosis=None, status=None, vet=None, time=None):
    vet = vet or random.choice(CLINIC_VETS[clinic])
    status = status or ("Completed" if off < 0 else "Scheduled")
    done = status == "Completed"
    lo, hi = COST[vtype]
    w = weight_on(pid, off) if done else None
    temp = round(random.uniform(100.5, 102.5), 1) if done and pet_info[pid]["sp"] in ("Dog", "Cat") else None
    cost = round(random.uniform(lo, hi), 2) if done else None
    visit_rows.append((pid, vet, ts(off, time or random.choice(times)), vtype, reason, status, w, temp,
                       diagnosis if done else None, cost))
    return len(visit_rows)


# Wellness visits with vaccinations
for pid, info in pet_info.items():
    sp = info["sp"]
    clinic = registrations[pid][0][0]
    if sp not in VACC_FOR:
        add_visit(pid, clinic, -random.randint(60, 300), "Wellness", "Annual exam", "Healthy, no concerns")
        continue
    vlist = VACC_FOR[sp][:]
    random.shuffle(vlist)
    n = {"Dog": 3, "Cat": 2}.get(sp, 1)
    given_off = -random.randint(40, 420)
    vid = add_visit(pid, clinic, given_off, "Wellness", "Annual exam and vaccines",
                    "Healthy" if info["w0"] <= info["target"] * 1.05 else "Overweight, diet plan discussed")
    for vac in sorted(vlist[:n]):
        months = vaccines[vac - 1][2]
        due = given_off + (365 if months == 12 else 1095)
        lot = f"L{random.randint(10000, 99999)}"
        vacc_rows.append((pid, vac, vid, d(given_off), d(due), lot))
    if pid % 3 == 0:  # a second, older booster for some pets
        vac = VACC_FOR[sp][0]
        old = given_off - random.randint(330, 380)
        if vac not in vlist[:n]:
            vacc_rows.append((pid, vac, None, d(old), d(old + 365 * (vaccines[vac - 1][2] // 12)), f"L{random.randint(10000, 99999)}"))

# Sick / dental / surgery / emergency / follow-up visits with prescriptions
problems = [
    (1, "Sick", "Limping on right hind leg", "Soft tissue strain", [(1, "75 mg", "Twice daily", 10, 0)]),
    (1, "Follow-up", "Recheck limp", "Strain resolved", []),
    (2, "Dental", "Dental cleaning", "Mild tartar, 1 extraction", [(10, "0.3 mL", "Once daily", 5, 0)]),
    (4, "Sick", "Itchy skin and paw licking", "Allergic dermatitis", [(2, "16 mg", "Twice daily", 14, 2)]),
    (5, "Sick", "Weight loss, increased thirst", "Hyperthyroidism", [(11, "2.5 mg", "Twice daily", 30, 5)]),
    (5, "Follow-up", "Thyroid recheck", "T4 normalizing", []),
    (6, "Emergency", "Ate a sock", "Foreign body, removed by endoscopy", [(9, "60 mg", "Once daily", 3, 0)]),
    (7, "Sick", "Ear scratching", "Otitis externa", [(8, "1 mL", "Once daily", 7, 0)]),
    (9, "Sick", "Stiff after walks", "Hip osteoarthritis", [(1, "100 mg", "Twice daily", 30, 3), (4, "300 mg", "Twice daily", 30, 3)]),
    (11, "Surgery", "Back pain, wobbly gait", "IVDD, hemilaminectomy", [(4, "100 mg", "Three times daily", 14, 1), (8, "2 mL", "Once daily", 7, 0)]),
    (11, "Follow-up", "Post-op recheck", "Healing well", []),
    (13, "Dental", "Bad breath", "Stage 2 periodontal disease", [(3, "62.5 mg", "Twice daily", 7, 0)]),
    (14, "Sick", "Diarrhea for 2 days", "Dietary indiscretion", [(7, "250 mg", "Twice daily", 5, 0)]),
    (15, "Wellness", "Weight check", "Overweight, calorie goal lowered", [(5, "1 chew", "Monthly", 90, 2)]),
    (16, "Sick", "Noisy breathing", "Brachycephalic airway, mild", []),
    (17, "Sick", "Sneezing", "Upper respiratory infection", [(12, "11 mg", "Once daily", 10, 0)]),
    (19, "Surgery", "Neuter", "Routine neuter", [(1, "50 mg", "Once daily", 5, 0)]),
    (21, "Wellness", "Parasite prevention", "Healthy", [(6, "1 mL", "Monthly", 90, 2)]),
    (23, "Sick", "Coughing", "Kennel cough", [(3, "500 mg", "Twice daily", 10, 0)]),
    (24, "Sick", "Not eating hay", "Overgrown molars", [(10, "0.1 mL", "Once daily", 5, 0)]),
    (12, "Sick", "Fur loss on back", "Mites", [(6, "0.2 mL", "Once", 1, 0)]),
    (20, "Sick", "Vomiting", "Hairball / mild gastritis", [(9, "4 mg", "Once daily", 3, 0)]),
]
for pid, vtype, reason, dx, rxs in problems:
    clinic = registrations[pid][-1][0]
    off = -random.randint(3, 160)
    if pid == 1 and vtype == "Follow-up":
        off = -12
    if pid == 1 and vtype == "Sick":
        off = -26
    vid = add_visit(pid, clinic, off, vtype, reason, dx, vet=1 if clinic == 1 and pid in (1, 2, 6) else None)
    for med, dose, freq, days, refills in rxs:
        rx_rows.append((vid, med, dose, freq, d(off), d(off + days), refills,
                        "Give with food" if medications[med - 1][1].startswith("NSAID") else None))

# A busier recent history for the demo clinic (Bluebell, clinic 1)
recent = [
    (2, -1, "Follow-up", "Recheck appetite", "Eating normally again", []),
    (6, -3, "Sick", "Coughing after daycare", "Mild kennel cough", [(3, "500 mg", "Twice daily", 10, 0)]),
    (18, -5, "Sick", "Drinking more water", "Early kidney changes, recheck in 3 months", []),
    (23, -8, "Wellness", "New-patient senior exam", "Overweight, early arthritis", [(1, "75 mg", "Twice daily", 14, 1)]),
    (2, -15, "Sick", "Vomiting hairballs", "Hairballs, diet change advised", []),
    (15, -21, "Follow-up", "Weight check", "Lost 0.5 lb, continue plan", []),
    (11, -24, "Follow-up", "Back recheck", "Improving, start short walks", []),
    (5, -33, "Follow-up", "Thyroid recheck", "Stable on current dose", []),
    (6, -40, "Dental", "Dental cleaning", "Mild tartar, no extractions", []),
    (1, -55, "Wellness", "Weight consult", "Overweight, calorie goal set at 1,460 kcal", []),
    (3, -62, "Sick", "Soft stool", "Diet change, more hay", []),
    (18, -70, "Wellness", "Annual exam", "Healthy", []),
    (23, -90, "Sick", "Head shaking", "Otitis externa", [(8, "1 mL", "Once daily", 7, 0)]),
    (15, -100, "Sick", "Itchy skin", "Allergic dermatitis", [(2, "5.4 mg", "Twice daily", 14, 1)]),
]
for pid, off, vtype, reason, dx, rxs in recent:
    vid = add_visit(pid, 1, off, vtype, reason, dx, vet=random.choice([1, 1, 2, 3]))
    for med, dose, freq, days, refills in rxs:
        rx_rows.append((vid, med, dose, freq, d(off), d(off + days), refills,
                        "Give with food" if medications[med - 1][1].startswith("NSAID") else None))
add_visit(11, 1, 0, "Follow-up", "Post-op mobility check", "Walking well, cleared for normal activity", status="Completed", vet=1, time="08:30")
add_visit(5, 1, 0, "Sick", "Not eating breakfast", status="Scheduled", vet=1, time="15:30")

# Cancelled visit and upcoming scheduled visits (calendar)
add_visit(10, 4, -20, "Wellness", "Annual exam", status="Cancelled")
add_visit(3, 1, -9, "Sick", "Not eating pellets", status="No-show")
upcoming = [(1, 1, 3, "Follow-up", "Weight check - diet plan", 1), (2, 1, 6, "Wellness", "Annual exam and vaccines", 1),
            (6, 1, 2, "Wellness", "Annual exam", 2), (18, 1, 9, "Dental", "Dental cleaning", 3),
            (11, 1, 14, "Follow-up", "Back recheck", 2), (15, 1, 1, "Follow-up", "Weight check", 1),
            (23, 1, 21, "Wellness", "Senior wellness exam", 1), (5, 1, 27, "Follow-up", "Thyroid recheck", 2),
            (4, 2, 5, "Wellness", "Annual exam", None), (9, 6, 8, "Follow-up", "Arthritis recheck", None),
            (13, 6, 12, "Wellness", "Annual exam", None), (17, 8, 4, "Follow-up", "Respiratory recheck", None),
            (19, 9, 16, "Wellness", "Booster vaccines", None), (3, 1, 10, "Wellness", "Rabbit wellness and RHDV2", 1)]
for pid, clinic, off, vtype, reason, vet in upcoming:
    add_visit(pid, clinic, off, vtype, reason, vet=vet)

# Sort visits by date so visit ids follow time (remap foreign keys)
def offset_of(row):
    s = row[2].s
    n = int(s.split("CURRENT_DATE ")[1].split(")")[0].replace("+ ", "").replace("- ", "-"))
    return (n, s)

order = sorted(range(len(visit_rows)), key=lambda i: offset_of(visit_rows[i]))
new_id = {old + 1: new + 1 for new, old in enumerate(order)}
visit_rows = [visit_rows[i] for i in order]
vacc_rows = [(p, v, new_id[vid] if vid else None, g, du, lot) for p, v, vid, g, du, lot in vacc_rows]
rx_rows = [(new_id[r[0]],) + r[1:] for r in rx_rows]

clinic_patient_rows = []
for pid, regs in registrations.items():
    for clinic, ago, share in regs:
        clinic_patient_rows.append((pid, clinic, d(-ago), share, "Active"))
clinic_patient_rows.append((10, 1, d(-400), False, "Inactive"))  # moved to another clinic

# --------------------------------------------------------------------------
# Write the script
# --------------------------------------------------------------------------
HEADER = r"""-- ==========================================================================
-- PetVitals: pet health tracking shared between owners and veterinary clinics
-- IS 302 Final Project - PostgreSQL build script (Supabase)
--
-- Builds the petvitals schema: 15 tables, constraints, indexes, reporting
-- views, sample data, and row-level security for the two app user types
-- (pet owner, veterinarian). Safe to run again and again: it drops and
-- rebuilds the petvitals schema inside one transaction.
--
-- Run it in the Supabase SQL Editor. All names, emails and records are
-- made up. Dates are relative to CURRENT_DATE so the demo stays current.
-- (Generated by sql/build_sql.py.)
-- ==========================================================================

BEGIN;

DROP SCHEMA IF EXISTS petvitals CASCADE;
CREATE SCHEMA petvitals;
SET search_path = petvitals, public;

-- ----- Reference data --------------------------------------------------------

CREATE TABLE species (
  species_id        integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  name              varchar(40)  NOT NULL UNIQUE,
  category          varchar(20)  NOT NULL CHECK (category IN ('Mammal','Bird','Reptile','Fish','Amphibian')),
  typical_lifespan_years smallint CHECK (typical_lifespan_years > 0)
);

CREATE TABLE breed (
  breed_id          integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  species_id        integer      NOT NULL REFERENCES species(species_id),
  name              varchar(60)  NOT NULL,
  min_weight_lbs    numeric(6,2) NOT NULL CHECK (min_weight_lbs > 0),
  max_weight_lbs    numeric(6,2) NOT NULL,
  life_expectancy_years smallint CHECK (life_expectancy_years > 0),
  UNIQUE (species_id, name),
  CHECK (max_weight_lbs >= min_weight_lbs)
);

CREATE TABLE food (
  food_id           integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  species_id        integer      NOT NULL REFERENCES species(species_id),
  brand             varchar(60)  NOT NULL,
  product           varchar(80)  NOT NULL,
  kcal_per_cup      smallint     NOT NULL CHECK (kcal_per_cup BETWEEN 50 AND 900),
  UNIQUE (brand, product)
);

CREATE TABLE vaccine (
  vaccine_id        integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  species_id        integer      NOT NULL REFERENCES species(species_id),
  name              varchar(60)  NOT NULL,
  booster_interval_months smallint NOT NULL CHECK (booster_interval_months BETWEEN 1 AND 60),
  is_core           boolean      NOT NULL DEFAULT false,
  UNIQUE (species_id, name)
);

CREATE TABLE medication (
  medication_id     integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  name              varchar(60)  NOT NULL UNIQUE,
  drug_class        varchar(60)  NOT NULL,
  form              varchar(20)  NOT NULL CHECK (form IN ('Tablet','Capsule','Liquid','Chewable','Topical','Injection')),
  dose_unit         varchar(10)  NOT NULL
);

-- ----- People and places -----------------------------------------------------

CREATE TABLE owner (
  owner_id          integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  first_name        varchar(40)  NOT NULL,
  last_name         varchar(40)  NOT NULL,
  email             varchar(120) NOT NULL UNIQUE CHECK (email LIKE '%_@_%'),
  phone             varchar(20),
  city              varchar(40),
  state             char(2)      NOT NULL DEFAULT 'UT',
  joined_on         date         NOT NULL DEFAULT CURRENT_DATE
);

CREATE TABLE clinic (
  clinic_id         integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  name              varchar(80)  NOT NULL UNIQUE,
  street            varchar(80)  NOT NULL,
  city              varchar(40)  NOT NULL,
  state             char(2)      NOT NULL DEFAULT 'UT',
  phone             varchar(20)  NOT NULL
);

CREATE TABLE veterinarian (
  vet_id            integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  clinic_id         integer      NOT NULL REFERENCES clinic(clinic_id),
  first_name        varchar(40)  NOT NULL,
  last_name         varchar(40)  NOT NULL,
  email             varchar(120) NOT NULL UNIQUE CHECK (email LIKE '%_@_%'),
  license_number    varchar(20)  NOT NULL UNIQUE,
  specialty         varchar(60)  NOT NULL DEFAULT 'General Practice'
);

-- ----- Pets and their care ---------------------------------------------------

CREATE TABLE pet (
  pet_id            integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  owner_id          integer      NOT NULL REFERENCES owner(owner_id) ON DELETE CASCADE,
  breed_id          integer      NOT NULL REFERENCES breed(breed_id),
  name              varchar(40)  NOT NULL,
  sex               char(1)      NOT NULL CHECK (sex IN ('M','F')),
  birth_date        date         CHECK (birth_date <= CURRENT_DATE),
  is_fixed          boolean      NOT NULL DEFAULT false,      -- spayed / neutered
  target_weight_lbs numeric(6,2) CHECK (target_weight_lbs > 0),
  daily_calorie_goal smallint    CHECK (daily_calorie_goal > 0),
  daily_activity_goal_min smallint CHECK (daily_activity_goal_min >= 0),
  microchip_number  varchar(15)  UNIQUE,
  UNIQUE (owner_id, name)
);

-- Association class: a pet is a patient of a clinic (Pet *--* Clinic)
CREATE TABLE clinic_patient (
  pet_id            integer      NOT NULL REFERENCES pet(pet_id) ON DELETE CASCADE,
  clinic_id         integer      NOT NULL REFERENCES clinic(clinic_id),
  registered_on     date         NOT NULL DEFAULT CURRENT_DATE,
  shares_home_logs  boolean      NOT NULL DEFAULT true,       -- owner lets the clinic see daily logs
  status            varchar(10)  NOT NULL DEFAULT 'Active' CHECK (status IN ('Active','Inactive')),
  PRIMARY KEY (pet_id, clinic_id)
);

CREATE TABLE visit (
  visit_id          integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  pet_id            integer      NOT NULL REFERENCES pet(pet_id) ON DELETE CASCADE,
  vet_id            integer      NOT NULL REFERENCES veterinarian(vet_id),
  scheduled_at      timestamp    NOT NULL,
  visit_type        varchar(12)  NOT NULL CHECK (visit_type IN ('Wellness','Sick','Follow-up','Dental','Emergency','Surgery')),
  reason            varchar(200) NOT NULL,
  status            varchar(10)  NOT NULL DEFAULT 'Scheduled' CHECK (status IN ('Scheduled','Completed','Cancelled','No-show')),
  weight_lbs        numeric(6,2) CHECK (weight_lbs > 0),
  temperature_f     numeric(4,1) CHECK (temperature_f BETWEEN 90 AND 110),
  diagnosis         varchar(200),
  cost              numeric(8,2) CHECK (cost >= 0),
  CHECK (status = 'Completed' OR (weight_lbs IS NULL AND diagnosis IS NULL AND cost IS NULL))
);

CREATE TABLE vaccination (
  vaccination_id    integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  pet_id            integer      NOT NULL REFERENCES pet(pet_id) ON DELETE CASCADE,
  vaccine_id        integer      NOT NULL REFERENCES vaccine(vaccine_id),
  visit_id          integer      REFERENCES visit(visit_id) ON DELETE SET NULL,  -- NULL = given elsewhere / before PetVitals
  given_on          date         NOT NULL CHECK (given_on <= CURRENT_DATE),
  next_due          date         NOT NULL,
  lot_number        varchar(20),
  CHECK (next_due > given_on),
  UNIQUE (pet_id, vaccine_id, given_on)
);

-- Association class: a medication prescribed at a visit (Visit *--* Medication)
CREATE TABLE prescription (
  visit_id          integer      NOT NULL REFERENCES visit(visit_id) ON DELETE CASCADE,
  medication_id     integer      NOT NULL REFERENCES medication(medication_id),
  dose              varchar(20)  NOT NULL,
  frequency         varchar(30)  NOT NULL,
  start_date        date         NOT NULL,
  end_date          date         NOT NULL,
  refills           smallint     NOT NULL DEFAULT 0 CHECK (refills BETWEEN 0 AND 12),
  instructions      varchar(200),
  PRIMARY KEY (visit_id, medication_id),
  CHECK (end_date >= start_date)
);

-- Home logs entered by owners
CREATE TABLE vital_log (
  log_id            integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  pet_id            integer      NOT NULL REFERENCES pet(pet_id) ON DELETE CASCADE,
  log_date          date         NOT NULL DEFAULT CURRENT_DATE CHECK (log_date <= CURRENT_DATE),
  weight_lbs        numeric(6,2) CHECK (weight_lbs > 0),
  activity_minutes  smallint     CHECK (activity_minutes BETWEEN 0 AND 600),
  energy_level      smallint     CHECK (energy_level BETWEEN 1 AND 5),
  notes             varchar(200),
  UNIQUE (pet_id, log_date)
);

CREATE TABLE feeding (
  feeding_id        integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  pet_id            integer      NOT NULL REFERENCES pet(pet_id) ON DELETE CASCADE,
  food_id           integer      NOT NULL REFERENCES food(food_id),
  fed_on            date         NOT NULL DEFAULT CURRENT_DATE CHECK (fed_on <= CURRENT_DATE),
  meal              varchar(10)  NOT NULL CHECK (meal IN ('Breakfast','Lunch','Dinner','Snack')),
  cups              numeric(4,2) NOT NULL CHECK (cups > 0 AND cups <= 20)
);

-- ==========================================================================
-- Sample data
-- ==========================================================================
"""

FOOTER = r"""
-- ==========================================================================
-- Indexes on commonly filtered and joined columns
-- ==========================================================================
CREATE INDEX idx_breed_species         ON breed (species_id);
CREATE INDEX idx_pet_owner             ON pet (owner_id);
CREATE INDEX idx_pet_breed             ON pet (breed_id);
CREATE INDEX idx_owner_email_lower     ON owner (lower(email));
CREATE INDEX idx_vet_email_lower       ON veterinarian (lower(email));
CREATE INDEX idx_vet_clinic            ON veterinarian (clinic_id);
CREATE INDEX idx_clinic_patient_clinic ON clinic_patient (clinic_id, status);
CREATE INDEX idx_visit_pet             ON visit (pet_id, scheduled_at);
CREATE INDEX idx_visit_vet             ON visit (vet_id, scheduled_at);
CREATE INDEX idx_visit_scheduled_at    ON visit (scheduled_at);
CREATE INDEX idx_visit_status          ON visit (status);
CREATE INDEX idx_vaccination_pet       ON vaccination (pet_id, vaccine_id);
CREATE INDEX idx_vaccination_next_due  ON vaccination (next_due);
CREATE INDEX idx_prescription_med      ON prescription (medication_id);
CREATE INDEX idx_feeding_pet_date      ON feeding (pet_id, fed_on);
CREATE INDEX idx_feeding_food          ON feeding (food_id);
-- vital_log (pet_id, log_date) is already indexed by its UNIQUE constraint

-- ==========================================================================
-- Reporting views (security_invoker: each user sees only rows RLS allows)
-- ==========================================================================

-- Most important report: one row per pet with its whole health picture
CREATE VIEW pet_health_summary WITH (security_invoker = true) AS
WITH latest_weight AS (
  SELECT DISTINCT ON (pet_id) pet_id, weight_lbs, log_date
  FROM (
    SELECT pet_id, weight_lbs, log_date FROM vital_log WHERE weight_lbs IS NOT NULL
    UNION ALL
    SELECT pet_id, weight_lbs, scheduled_at::date FROM visit WHERE weight_lbs IS NOT NULL
  ) w
  ORDER BY pet_id, log_date DESC
),
cal7 AS (
  SELECT f.pet_id, round(sum(f.cups * fd.kcal_per_cup) / 7.0) AS avg_daily_calories_7d
  FROM feeding f JOIN food fd ON fd.food_id = f.food_id
  WHERE f.fed_on >= CURRENT_DATE - 7 AND f.fed_on < CURRENT_DATE   -- last 7 full days
  GROUP BY f.pet_id
),
act7 AS (
  SELECT pet_id, round(avg(activity_minutes)) AS avg_activity_min_7d
  FROM vital_log WHERE log_date >= CURRENT_DATE - 7 AND log_date < CURRENT_DATE
  GROUP BY pet_id
),
vacc AS (
  -- latest dose of each vaccine for each pet
  SELECT pet_id,
         min(next_due) AS next_vaccine_due,
         count(*) FILTER (WHERE next_due < CURRENT_DATE) AS overdue_vaccines
  FROM (SELECT DISTINCT ON (pet_id, vaccine_id) pet_id, vaccine_id, next_due
        FROM vaccination ORDER BY pet_id, vaccine_id, given_on DESC) v
  GROUP BY pet_id
),
visits AS (
  SELECT pet_id,
         max(scheduled_at) FILTER (WHERE status = 'Completed') AS last_visit,
         min(scheduled_at) FILTER (WHERE status = 'Scheduled' AND scheduled_at >= CURRENT_DATE) AS next_appointment,
         count(*) FILTER (WHERE status = 'Completed') AS completed_visits,
         coalesce(sum(cost), 0) AS lifetime_vet_cost
  FROM visit GROUP BY pet_id
),
home_clinic AS (
  SELECT DISTINCT ON (cp.pet_id) cp.pet_id, c.clinic_id, c.name AS clinic_name
  FROM clinic_patient cp JOIN clinic c ON c.clinic_id = cp.clinic_id
  WHERE cp.status = 'Active'
  ORDER BY cp.pet_id, cp.registered_on
)
SELECT p.pet_id,
       p.name                                  AS pet_name,
       s.name                                  AS species,
       b.name                                  AS breed,
       p.sex,
       date_part('year', age(CURRENT_DATE, p.birth_date))::int AS age_years,
       o.owner_id,
       o.first_name || ' ' || o.last_name      AS owner_name,
       o.phone                                 AS owner_phone,
       hc.clinic_id                            AS primary_clinic_id,
       hc.clinic_name                          AS primary_clinic,
       lw.weight_lbs                           AS latest_weight_lbs,
       lw.log_date                             AS weighed_on,
       p.target_weight_lbs,
       round(100.0 * (lw.weight_lbs - p.target_weight_lbs) / p.target_weight_lbs, 1) AS pct_over_target,
       CASE WHEN lw.weight_lbs > p.target_weight_lbs * 1.10 THEN 'Overweight'
            WHEN lw.weight_lbs < p.target_weight_lbs * 0.90 THEN 'Underweight'
            ELSE 'Healthy' END                 AS weight_status,
       p.daily_calorie_goal,
       c7.avg_daily_calories_7d,
       p.daily_activity_goal_min,
       a7.avg_activity_min_7d,
       v.next_vaccine_due,
       coalesce(v.overdue_vaccines, 0)         AS overdue_vaccines,
       vs.last_visit,
       vs.next_appointment,
       coalesce(vs.completed_visits, 0)        AS completed_visits,
       coalesce(vs.lifetime_vet_cost, 0)       AS lifetime_vet_cost
FROM pet p
JOIN owner o   ON o.owner_id = p.owner_id
JOIN breed b   ON b.breed_id = p.breed_id
JOIN species s ON s.species_id = b.species_id
LEFT JOIN home_clinic hc   ON hc.pet_id = p.pet_id
LEFT JOIN latest_weight lw ON lw.pet_id = p.pet_id
LEFT JOIN cal7 c7          ON c7.pet_id = p.pet_id
LEFT JOIN act7 a7          ON a7.pet_id = p.pet_id
LEFT JOIN vacc v           ON v.pet_id = p.pet_id
LEFT JOIN visits vs        ON vs.pet_id = p.pet_id;

-- Appointment calendar / visit history with pet, owner, vet and clinic
CREATE VIEW visit_schedule WITH (security_invoker = true) AS
SELECT v.visit_id, v.scheduled_at, v.scheduled_at::date AS visit_date, v.visit_type, v.reason, v.status,
       v.weight_lbs, v.temperature_f, v.diagnosis, v.cost,
       p.pet_id, p.name AS pet_name, s.name AS species, b.name AS breed,
       o.owner_id, o.first_name || ' ' || o.last_name AS owner_name, o.phone AS owner_phone,
       vt.vet_id, 'Dr. ' || vt.first_name || ' ' || vt.last_name AS vet_name,
       c.clinic_id, c.name AS clinic_name,
       (SELECT count(*) FROM prescription rx WHERE rx.visit_id = v.visit_id) AS prescriptions,
       (SELECT count(*) FROM vaccination va WHERE va.visit_id = v.visit_id) AS vaccines_given
FROM visit v
JOIN pet p           ON p.pet_id = v.pet_id
JOIN breed b         ON b.breed_id = p.breed_id
JOIN species s       ON s.species_id = b.species_id
JOIN owner o         ON o.owner_id = p.owner_id
JOIN veterinarian vt ON vt.vet_id = v.vet_id
JOIN clinic c        ON c.clinic_id = vt.clinic_id;

-- Latest dose of every vaccine each pet has had, with its due status
CREATE VIEW vaccination_status WITH (security_invoker = true) AS
SELECT DISTINCT ON (va.pet_id, va.vaccine_id)
       va.pet_id, p.name AS pet_name, va.vaccine_id, vc.name AS vaccine, vc.is_core,
       va.given_on, va.next_due,
       CASE WHEN va.next_due < CURRENT_DATE THEN 'Overdue'
            WHEN va.next_due < CURRENT_DATE + 30 THEN 'Due soon'
            ELSE 'Current' END AS due_status,
       o.owner_id, o.first_name || ' ' || o.last_name AS owner_name
FROM vaccination va
JOIN vaccine vc ON vc.vaccine_id = va.vaccine_id
JOIN pet p      ON p.pet_id = va.pet_id
JOIN owner o    ON o.owner_id = p.owner_id
ORDER BY va.pet_id, va.vaccine_id, va.given_on DESC;

-- One row per pet per day: calories eaten, weight and activity (used by the notebook)
CREATE VIEW daily_intake WITH (security_invoker = true) AS
SELECT p.pet_id, p.name AS pet_name, s.name AS species, d.day,
       f.calories, p.daily_calorie_goal, vl.weight_lbs, vl.activity_minutes, vl.energy_level
FROM (SELECT pet_id, fed_on AS day FROM feeding
      UNION SELECT pet_id, log_date FROM vital_log) d
JOIN pet p     ON p.pet_id = d.pet_id
JOIN breed b   ON b.breed_id = p.breed_id
JOIN species s ON s.species_id = b.species_id
LEFT JOIN (SELECT fe.pet_id, fe.fed_on, round(sum(fe.cups * fd.kcal_per_cup)) AS calories
           FROM feeding fe JOIN food fd ON fd.food_id = fe.food_id
           GROUP BY fe.pet_id, fe.fed_on) f ON f.pet_id = d.pet_id AND f.fed_on = d.day
LEFT JOIN vital_log vl ON vl.pet_id = d.pet_id AND vl.log_date = d.day;

-- ==========================================================================
-- App security. Logins live in Supabase Auth (auth.users). Each login's user
-- type lives in a separate schema, petvitals_auth, that this script never
-- drops, so the test logins survive a rebuild.
-- ==========================================================================
CREATE SCHEMA IF NOT EXISTS petvitals_auth;
CREATE TABLE IF NOT EXISTS petvitals_auth.app_user (
  user_id     uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email       varchar(120) NOT NULL UNIQUE,
  user_type   varchar(10)  NOT NULL CHECK (user_type IN ('owner','vet')),
  created_at  timestamptz  NOT NULL DEFAULT now()
);
ALTER TABLE petvitals_auth.app_user ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS app_user_self ON petvitals_auth.app_user;
CREATE POLICY app_user_self ON petvitals_auth.app_user FOR SELECT TO authenticated USING (user_id = auth.uid());
GRANT USAGE ON SCHEMA petvitals_auth TO authenticated;
GRANT SELECT ON petvitals_auth.app_user TO authenticated;

-- Helper functions used by the policies (SECURITY DEFINER so they can read
-- the lookup tables without recursive RLS checks)
CREATE FUNCTION petvitals.my_user_type() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT user_type FROM petvitals_auth.app_user WHERE user_id = auth.uid()
$$;

CREATE FUNCTION petvitals.my_owner_id() RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT o.owner_id FROM petvitals.owner o
  JOIN petvitals_auth.app_user u ON lower(u.email) = lower(o.email)
  WHERE u.user_id = auth.uid() AND u.user_type = 'owner'
$$;

CREATE FUNCTION petvitals.my_vet_id() RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT v.vet_id FROM petvitals.veterinarian v
  JOIN petvitals_auth.app_user u ON lower(u.email) = lower(v.email)
  WHERE u.user_id = auth.uid() AND u.user_type = 'vet'
$$;

CREATE FUNCTION petvitals.my_clinic_id() RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT clinic_id FROM petvitals.veterinarian WHERE vet_id = petvitals.my_vet_id()
$$;

-- Owner of the pet, or a vet at a clinic where the pet is an active patient
CREATE FUNCTION petvitals.can_see_pet(p_pet_id integer) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM petvitals.pet WHERE pet_id = p_pet_id AND owner_id = petvitals.my_owner_id())
      OR EXISTS (SELECT 1 FROM petvitals.clinic_patient
                 WHERE pet_id = p_pet_id AND clinic_id = petvitals.my_clinic_id() AND status = 'Active')
$$;

-- Daily home logs: the owner, or a clinic the owner chose to share them with
CREATE FUNCTION petvitals.can_see_home_logs(p_pet_id integer) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM petvitals.pet WHERE pet_id = p_pet_id AND owner_id = petvitals.my_owner_id())
      OR EXISTS (SELECT 1 FROM petvitals.clinic_patient
                 WHERE pet_id = p_pet_id AND clinic_id = petvitals.my_clinic_id()
                   AND status = 'Active' AND shares_home_logs)
$$;

CREATE FUNCTION petvitals.owns_pet(p_pet_id integer) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM petvitals.pet WHERE pet_id = p_pet_id AND owner_id = petvitals.my_owner_id())
$$;

-- API access for signed-in users only; RLS decides which rows
GRANT USAGE ON SCHEMA petvitals TO authenticated;
GRANT SELECT ON ALL TABLES IN SCHEMA petvitals TO authenticated;
GRANT INSERT, UPDATE, DELETE ON pet, vital_log, feeding, visit, vaccination, prescription, clinic_patient TO authenticated;
GRANT UPDATE ON owner TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA petvitals TO authenticated;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['species','breed','food','vaccine','medication','owner','clinic','veterinarian',
                           'pet','clinic_patient','visit','vaccination','prescription','vital_log','feeding'] LOOP
    EXECUTE format('ALTER TABLE petvitals.%I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
  -- Shared reference lists: every signed-in user can read them
  FOREACH t IN ARRAY ARRAY['species','breed','food','vaccine','medication','clinic','veterinarian'] LOOP
    EXECUTE format('CREATE POLICY read_all ON petvitals.%I FOR SELECT TO authenticated USING (true)', t);
  END LOOP;
END $$;

-- Owners see themselves; vets see the owners of their clinic's patients
CREATE POLICY owner_select ON owner FOR SELECT TO authenticated
  USING (owner_id = my_owner_id()
         OR EXISTS (SELECT 1 FROM pet p WHERE p.owner_id = owner.owner_id AND can_see_pet(p.pet_id)));
CREATE POLICY owner_update ON owner FOR UPDATE TO authenticated
  USING (owner_id = my_owner_id()) WITH CHECK (owner_id = my_owner_id());

-- Pets: owners manage their own; vets can view and update clinical goals of their patients
CREATE POLICY pet_select ON pet FOR SELECT TO authenticated USING (can_see_pet(pet_id));
CREATE POLICY pet_insert ON pet FOR INSERT TO authenticated WITH CHECK (owner_id = my_owner_id());
CREATE POLICY pet_update ON pet FOR UPDATE TO authenticated USING (can_see_pet(pet_id)) WITH CHECK (can_see_pet(pet_id));
CREATE POLICY pet_delete ON pet FOR DELETE TO authenticated USING (owner_id = my_owner_id());

-- Clinic registrations: owners share a pet with a clinic; vets register patients at their clinic
CREATE POLICY cp_select ON clinic_patient FOR SELECT TO authenticated
  USING (owns_pet(pet_id) OR clinic_id = my_clinic_id());
CREATE POLICY cp_insert ON clinic_patient FOR INSERT TO authenticated
  WITH CHECK (owns_pet(pet_id) OR clinic_id = my_clinic_id());
CREATE POLICY cp_update ON clinic_patient FOR UPDATE TO authenticated
  USING (owns_pet(pet_id) OR clinic_id = my_clinic_id());

-- Visits, vaccinations, prescriptions: visible to anyone who can see the pet;
-- only vets at the pet's clinic record them
CREATE POLICY visit_select ON visit FOR SELECT TO authenticated USING (can_see_pet(pet_id));
CREATE POLICY visit_write ON visit FOR INSERT TO authenticated
  WITH CHECK (my_user_type() = 'vet' AND can_see_pet(pet_id)
              AND vet_id IN (SELECT vet_id FROM veterinarian WHERE clinic_id = my_clinic_id()));
CREATE POLICY visit_update ON visit FOR UPDATE TO authenticated
  USING (my_user_type() = 'vet' AND can_see_pet(pet_id));

CREATE POLICY vacc_select ON vaccination FOR SELECT TO authenticated USING (can_see_pet(pet_id));
CREATE POLICY vacc_insert ON vaccination FOR INSERT TO authenticated
  WITH CHECK (my_user_type() = 'vet' AND can_see_pet(pet_id));

CREATE POLICY rx_select ON prescription FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM visit v WHERE v.visit_id = prescription.visit_id AND can_see_pet(v.pet_id)));
CREATE POLICY rx_insert ON prescription FOR INSERT TO authenticated
  WITH CHECK (my_user_type() = 'vet'
              AND EXISTS (SELECT 1 FROM visit v WHERE v.visit_id = prescription.visit_id AND can_see_pet(v.pet_id)));

-- Home logs: owners write; shared clinics can read
CREATE POLICY vital_select ON vital_log FOR SELECT TO authenticated USING (can_see_home_logs(pet_id));
CREATE POLICY vital_insert ON vital_log FOR INSERT TO authenticated WITH CHECK (owns_pet(pet_id));
CREATE POLICY vital_update ON vital_log FOR UPDATE TO authenticated USING (owns_pet(pet_id));
CREATE POLICY vital_delete ON vital_log FOR DELETE TO authenticated USING (owns_pet(pet_id));

CREATE POLICY feeding_select ON feeding FOR SELECT TO authenticated USING (can_see_home_logs(pet_id));
CREATE POLICY feeding_insert ON feeding FOR INSERT TO authenticated WITH CHECK (owns_pet(pet_id));
CREATE POLICY feeding_delete ON feeding FOR DELETE TO authenticated USING (owns_pet(pet_id));

-- Read-only analyst login for the Colab notebook, if it has been created
-- (see sql/setup_once.sql). Rebuilding the schema drops its old grants and
-- policies, so they are put back here.
DO $$
DECLARE t text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'petvitals_analyst') THEN
    GRANT USAGE ON SCHEMA petvitals TO petvitals_analyst;
    GRANT SELECT ON ALL TABLES IN SCHEMA petvitals TO petvitals_analyst;
    FOREACH t IN ARRAY ARRAY['species','breed','food','vaccine','medication','owner','clinic','veterinarian',
                             'pet','clinic_patient','visit','vaccination','prescription','vital_log','feeding'] LOOP
      EXECUTE format('CREATE POLICY analyst_read ON petvitals.%I FOR SELECT TO petvitals_analyst USING (true)', t);
    END LOOP;
  END IF;
END $$;

COMMIT;

-- Quick check: row counts per table
SELECT 'species' AS table_name, count(*) FROM petvitals.species UNION ALL
SELECT 'breed', count(*) FROM petvitals.breed UNION ALL
SELECT 'food', count(*) FROM petvitals.food UNION ALL
SELECT 'vaccine', count(*) FROM petvitals.vaccine UNION ALL
SELECT 'medication', count(*) FROM petvitals.medication UNION ALL
SELECT 'owner', count(*) FROM petvitals.owner UNION ALL
SELECT 'clinic', count(*) FROM petvitals.clinic UNION ALL
SELECT 'veterinarian', count(*) FROM petvitals.veterinarian UNION ALL
SELECT 'pet', count(*) FROM petvitals.pet UNION ALL
SELECT 'clinic_patient', count(*) FROM petvitals.clinic_patient UNION ALL
SELECT 'visit', count(*) FROM petvitals.visit UNION ALL
SELECT 'vaccination', count(*) FROM petvitals.vaccination UNION ALL
SELECT 'prescription', count(*) FROM petvitals.prescription UNION ALL
SELECT 'vital_log', count(*) FROM petvitals.vital_log UNION ALL
SELECT 'feeding', count(*) FROM petvitals.feeding;
"""

parts = [HEADER]
parts.append(insert("species", ["name", "category", "typical_lifespan_years"], species))
parts.append(insert("breed", ["species_id", "name", "min_weight_lbs", "max_weight_lbs", "life_expectancy_years"],
                    [(SP[s], n, lo, hi, le) for s, n, lo, hi, le in breeds]))
parts.append(insert("food", ["species_id", "brand", "product", "kcal_per_cup"],
                    [(SP[s], b, p, k) for b, p, s, k in foods]))
parts.append(insert("vaccine", ["species_id", "name", "booster_interval_months", "is_core"],
                    [(SP[s], n, m, c) for s, n, m, c in vaccines]))
parts.append(insert("medication", ["name", "drug_class", "form", "dose_unit"], medications))
parts.append(insert("owner", ["first_name", "last_name", "email", "phone", "city", "joined_on"],
                    [(f, l, e, p, c, d(-j)) for f, l, e, p, c, j in owners]))
parts.append(insert("clinic", ["name", "street", "city", "phone"], clinics))
parts.append(insert("veterinarian", ["clinic_id", "first_name", "last_name", "email", "license_number", "specialty"], vets))
parts.append(insert("pet", ["owner_id", "breed_id", "name", "sex", "birth_date", "is_fixed", "target_weight_lbs",
                            "daily_calorie_goal", "daily_activity_goal_min", "microchip_number"], pet_rows))
parts.append(insert("clinic_patient", ["pet_id", "clinic_id", "registered_on", "shares_home_logs", "status"], clinic_patient_rows))
parts.append(insert("visit", ["pet_id", "vet_id", "scheduled_at", "visit_type", "reason", "status", "weight_lbs",
                              "temperature_f", "diagnosis", "cost"], visit_rows))
parts.append(insert("vaccination", ["pet_id", "vaccine_id", "visit_id", "given_on", "next_due", "lot_number"], vacc_rows))
parts.append(insert("prescription", ["visit_id", "medication_id", "dose", "frequency", "start_date", "end_date",
                                     "refills", "instructions"], rx_rows))
parts.append("-- Daily home logs for the last 6 weeks\n")
parts.append(insert("vital_log", ["pet_id", "log_date", "weight_lbs", "activity_minutes", "energy_level", "notes"],
                    vital_rows, per_line=4))
parts.append(insert("feeding", ["pet_id", "food_id", "fed_on", "meal", "cups"], feeding_rows, per_line=5))
parts.append(FOOTER)

OUT.write_text("\n".join(parts), encoding="utf-8", newline="\n")
print(f"wrote {OUT}  visits={len(visit_rows)} vacc={len(vacc_rows)} rx={len(rx_rows)} "
      f"vital={len(vital_rows)} feeding={len(feeding_rows)}")
