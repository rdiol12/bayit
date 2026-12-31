from ui import *

# Splitting a bill, in Python. The names and the tip stay for next time.
people = store.get("people", ["דנה", "יוסי", "נועה"])
tip = store.get("tip", 12)
total = ""
name = ""


def typed_total(value):
    global total
    total = value


def typed_name(value):
    global name
    name = value


def add():
    global name
    if name.strip():
        people.append(name.strip())
        store.set("people", people)
        app.haptic()
    name = ""


def remove(i):
    people.pop(i)
    store.set("people", people)


def set_tip(value):
    global tip
    tip = value
    store.set("tip", tip)


def amount():
    try:
        return float(total)
    except ValueError:
        return 0


def view():
    whole = amount() * (1 + tip / 100)
    each = whole / len(people) if people else 0
    return Screen(
        Card(
            Text("לכל אחד", color="gray", align="center"),
            Text(f"₪{each:,.2f}", size=44, bold=True, align="center"),
            Text(f"סך הכל עם הטיפ: ₪{whole:,.2f}", color="gray", align="center"),
        ),
        Input(value=total, on_change=typed_total, placeholder="סכום החשבון", keyboard="decimal-pad"),
        Row([Button(f"{t}%", on_press=lambda t=t: set_tip(t), kind="filled" if t == tip else "plain", flex=1) for t in (0, 10, 12, 15)]),
        Row(Input(value=name, on_change=typed_name, on_submit=add, placeholder="עוד מישהו", flex=1), Button("הוספה", on_press=add)),
        [Card(Row(Text(p, flex=1), Text(f"₪{each:,.2f}", bold=True), Icon("trash-outline", color="red")), on_press=lambda i=i: remove(i))
         for i, p in enumerate(people)],
        title="מחלקים חשבון",
    )
