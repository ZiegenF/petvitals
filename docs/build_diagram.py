"""Draws the PetVitals UML Domain Class Diagram as SVG (docs/domain-class-diagram.svg).

Layout is a hand-placed grid chosen so no association lines cross.
"""
from pathlib import Path

W_BOX = 270
COLS = [30, 400, 770, 1140, 1510]
HEAD = 34
LINE = 19
PAD = 10

classes = {
    "Species": ["name: String", "category: String", "typicalLifespanYears: Integer"],
    "Breed": ["name: String", "minWeightLbs: Decimal", "maxWeightLbs: Decimal", "lifeExpectancyYears: Integer"],
    "Owner": ["firstName: String", "lastName: String", "email: String", "phone: String", "city: String",
              "state: String", "joinedOn: Date"],
    "VitalLog": ["logDate: Date", "weightLbs: Decimal", "activityMinutes: Integer", "energyLevel: Integer {1..5}",
                 "notes: String"],
    "Food": ["brand: String", "product: String", "kcalPerCup: Integer"],
    "Feeding": ["fedOn: Date", "meal: {Breakfast, Lunch,", "   Dinner, Snack}", "cups: Decimal", "/calories: Integer"],
    "Pet": ["name: String", "sex: {M, F}", "birthDate: Date", "/ageYears: Integer", "isFixed: Boolean",
            "targetWeightLbs: Decimal", "dailyCalorieGoal: Integer", "dailyActivityGoalMin: Integer",
            "microchipNumber: String"],
    "Clinic": ["name: String", "street: String", "city: String", "state: String", "phone: String"],
    "ClinicPatient": ["registeredOn: Date", "sharesHomeLogs: Boolean", "status: {Active, Inactive}"],
    "Vaccine": ["name: String", "boosterIntervalMonths: Integer", "isCore: Boolean"],
    "Vaccination": ["givenOn: Date", "nextDue: Date", "lotNumber: String"],
    "Visit": ["scheduledAt: DateTime", "visitType: {Wellness, Sick,", "   Follow-up, Dental,", "   Emergency, Surgery}",
              "reason: String", "status: {Scheduled, Completed,", "   Cancelled, No-show}", "weightLbs: Decimal",
              "temperatureF: Decimal", "diagnosis: String", "cost: Money"],
    "Veterinarian": ["firstName: String", "lastName: String", "email: String", "licenseNumber: String",
                     "specialty: String"],
    "Medication": ["name: String", "drugClass: String", "form: {Tablet, Capsule, Liquid,", "   Chewable, Topical, Injection}",
                   "doseUnit: String"],
    "Prescription": ["dose: String", "frequency: String", "startDate: Date", "endDate: Date", "refills: Integer",
                     "instructions: String"],
}
ASSOC_CLASSES = {"ClinicPatient", "Prescription"}


def h(name):
    return HEAD + PAD + LINE * len(classes[name]) + 4


R0, R1, R2, R3 = 30, 330, 670, 1090
pos = {
    "Species": (0, R0), "Breed": (1, R0), "Owner": (2, R0), "VitalLog": (3, R0),
    "Food": (0, R1), "Feeding": (1, R1), "Pet": (2, R1 - 20), "Clinic": (4, R1),
    "ClinicPatient": (3, R1 + 150),
    "Vaccine": (0, R2 + 40), "Vaccination": (1, R2 + 40), "Visit": (2, R2), "Veterinarian": (4, R2 + 40),
    "Medication": (2, R3), "Prescription": (3, R2 + 300),
}
box = {}
for n, (c, y) in pos.items():
    box[n] = (COLS[c], y, W_BOX, h(n))


def L(n): return box[n][0]
def Rt(n): return box[n][0] + box[n][2]
def T(n): return box[n][1]
def B(n): return box[n][1] + box[n][3]
def CX(n): return box[n][0] + box[n][2] / 2
def CY(n): return box[n][1] + box[n][3] / 2


svg = []
TEXT = "#1d2b36"
STROKE = "#1d2b36"
HEADER = "#d9efe9"
ASSOC_HEADER = "#fdf1d8"


def line(points, dashed=False):
    d = " ".join(f"{x:.0f},{y:.0f}" for x, y in points)
    dash = ' stroke-dasharray="7 5"' if dashed else ""
    svg.append(f'<polyline points="{d}" fill="none" stroke="{STROKE}" stroke-width="1.6"{dash}/>')


def label(x, y, text, anchor="start", size=13, weight="600", italic=False):
    style = ' font-style="italic"' if italic else ""
    svg.append(f'<text x="{x:.0f}" y="{y:.0f}" text-anchor="{anchor}" font-size="{size}" font-weight="{weight}"'
               f' fill="{TEXT}"{style}>{text}</text>')


def assoc(points, m1, m2, name=None, name_at=None, m1_off=(6, -6), m2_off=(6, -6), name_anchor="middle"):
    line(points)
    (x1, y1), (x2, y2) = points[0], points[-1]
    label(x1 + m1_off[0], y1 + m1_off[1], m1, "start" if m1_off[0] >= 0 else "end")
    label(x2 + m2_off[0], y2 + m2_off[1], m2, "start" if m2_off[0] >= 0 else "end")
    if name:
        nx, ny = name_at
        label(nx, ny, name, name_anchor, 12, "400", True)


# ----- associations (drawn first, under the boxes) -----
# Species - Breed (horizontal)
y = T("Species") + 40
assoc([(Rt("Species"), y), (L("Breed"), y)], "1", "0..*", "includes ►", ((Rt("Species") + L("Breed")) / 2, y - 8),
      m2_off=(-6, 18), m1_off=(6, 18))
# Species - Food (vertical)
x = CX("Species")
assoc([(x, B("Species")), (x, T("Food"))], "1", "0..*", "eaten by ▼", (x + 8, (B("Species") + T("Food")) / 2 + 4),
      m1_off=(-8, 18), m2_off=(-8, -8), name_anchor="start")
# Species - Vaccine (left gutter)
gx = 12
y1 = T("Species") + 20
y2 = T("Vaccine") + 30
assoc([(L("Species"), y1), (gx, y1), (gx, y2), (L("Vaccine"), y2)], "1", "0..*")
label(gx + 6, (B("Food") + T("Vaccine")) / 2 + 4, "protected by ▼", "start", 12, "400", True)
# Breed - Pet (diagonal)
assoc([(Rt("Breed") - 30, B("Breed")), (L("Pet") + 30, T("Pet"))], "1", "0..*", "is breed of",
      ((Rt("Breed") + L("Pet")) / 2 + 26, (B("Breed") + T("Pet")) / 2 - 4), m1_off=(-12, 18), m2_off=(-12, -8), name_anchor="start")
# Owner - Pet (vertical)
x = CX("Owner")
assoc([(x, B("Owner")), (x, T("Pet"))], "1", "0..*", "owns ▼", (x + 8, (B("Owner") + T("Pet")) / 2 + 4),
      m1_off=(-8, 18), m2_off=(-8, -8), name_anchor="start")
# VitalLog - Pet (diagonal)
assoc([(Rt("Pet") - 30, T("Pet")), (L("VitalLog") + 40, B("VitalLog"))], "1", "0..*", "◄ logged for",
      ((Rt("Pet") + L("VitalLog")) / 2 + 30, (T("Pet") + B("VitalLog")) / 2 + 10), m1_off=(10, -6), m2_off=(10, 18),
      name_anchor="start")
# Food - Feeding (horizontal)
y = T("Food") + 50
assoc([(Rt("Food"), y), (L("Feeding"), y)], "1", "0..*", "served in ►", ((Rt("Food") + L("Feeding")) / 2, y - 8),
      m1_off=(6, 18), m2_off=(-6, 18))
# Feeding - Pet (horizontal)
y = T("Feeding") + 50
assoc([(Rt("Feeding"), y), (L("Pet"), y)], "0..*", "1", "◄ eats", ((Rt("Feeding") + L("Pet")) / 2, y - 8),
      m1_off=(6, 18), m2_off=(-6, 18))
# Pet - Clinic (horizontal) with association class ClinicPatient
y = T("Clinic") + 40
assoc([(Rt("Pet"), y), (L("Clinic"), y)], "0..*", "0..*", "is patient of ►", ((Rt("Pet") + L("Clinic")) / 2, y - 8),
      m1_off=(6, 18), m2_off=(-6, 18))
line([(CX("ClinicPatient"), y), (CX("ClinicPatient"), T("ClinicPatient"))], dashed=True)
# Clinic - Veterinarian (vertical)
x = CX("Clinic")
assoc([(x, B("Clinic")), (x, T("Veterinarian"))], "1", "1..*", "employs ▼", (x + 8, (B("Clinic") + T("Veterinarian")) / 2 + 4),
      m1_off=(-8, 18), m2_off=(-8, -8), name_anchor="start")
# Pet - Visit (vertical)
x = CX("Pet")
assoc([(x, B("Pet")), (x, T("Visit"))], "1", "0..*", "attends ▼", (x + 8, (B("Pet") + T("Visit")) / 2 + 4),
      m1_off=(-8, 18), m2_off=(-8, -8), name_anchor="start")
# Visit - Veterinarian (horizontal)
y = T("Veterinarian") + 40
assoc([(Rt("Visit"), y), (L("Veterinarian"), y)], "0..*", "1", "◄ conducts", ((Rt("Visit") + L("Veterinarian")) / 2, y - 8),
      m1_off=(6, 18), m2_off=(-6, 18))
# Vaccine - Vaccination (horizontal)
y = T("Vaccination") + 45
assoc([(Rt("Vaccine"), y), (L("Vaccination"), y)], "1", "0..*", "given as ►", ((Rt("Vaccine") + L("Vaccination")) / 2, y - 8),
      m1_off=(6, 18), m2_off=(-6, 18))
# Vaccination - Visit (horizontal)
y = T("Vaccination") + 95
assoc([(Rt("Vaccination"), y), (L("Visit"), y)], "0..*", "0..1", "◄ given during", ((Rt("Vaccination") + L("Visit")) / 2, y - 8),
      m1_off=(6, 18), m2_off=(-6, 18))
# Pet - Vaccination (diagonal)
assoc([(L("Pet") + 30, B("Pet")), (Rt("Vaccination") - 30, T("Vaccination"))], "1", "0..*", "receives",
      ((L("Pet") + Rt("Vaccination")) / 2 - 22, (B("Pet") + T("Vaccination")) / 2 + 4), m1_off=(-12, 18), m2_off=(-12, -8),
      name_anchor="end")
# Visit - Medication (vertical) with association class Prescription
x = CX("Visit")
assoc([(x, B("Visit")), (x, T("Medication"))], "0..*", "0..*", "prescribes ▼", (x - 8, (B("Visit") + T("Medication")) / 2 - 30),
      m1_off=(-8, 18), m2_off=(-8, -8), name_anchor="end")
py = CY("Prescription")
line([(x, py), (L("Prescription"), py)], dashed=True)


# ----- class boxes -----
def draw_box(name):
    x, y, w, hh = box[name]
    fill = ASSOC_HEADER if name in ASSOC_CLASSES else HEADER
    svg.append(f'<rect x="{x}" y="{y}" width="{w}" height="{hh}" fill="white" stroke="{STROKE}" stroke-width="1.6" rx="3"/>')
    svg.append(f'<rect x="{x + 0.8}" y="{y + 0.8}" width="{w - 1.6}" height="{HEAD - 0.8}" fill="{fill}" rx="2"/>')
    svg.append(f'<line x1="{x}" x2="{x + w}" y1="{y + HEAD}" y2="{y + HEAD}" stroke="{STROKE}" stroke-width="1.6"/>')
    label(x + w / 2, y + 22, name, "middle", 16, "800")
    for i, a in enumerate(classes[name]):
        indent = 14 if a.startswith("   ") else 0
        label(x + 12 + indent, y + HEAD + PAD + 4 + LINE * i + 9, a.strip().replace("<", "&lt;"), "start", 13.5, "400")


for n in classes:
    draw_box(n)

# Legend
W = COLS[-1] + W_BOX + 30
H = max(B(n) for n in classes) + 70
label(30, H - 30, "PetVitals - Domain Class Diagram", "start", 18, "800")
label(30, H - 10, "Yellow headers are association classes. \"/\" marks a derived attribute. Keys are omitted except identifiers used in practice (microchip, license, lot numbers).",
      "start", 12.5, "400")

out = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" '
       f'font-family="Segoe UI, Helvetica, Arial, sans-serif">'
       f'<rect width="100%" height="100%" fill="white"/>' + "\n".join(svg) + "</svg>")
Path(__file__).with_name("domain-class-diagram.svg").write_text(out, encoding="utf-8")
print("ok", W, H)
