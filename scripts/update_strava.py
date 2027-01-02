#!/usr/bin/env python3
"""Aktualisiert js/strava-data.js mit neuen Strava-Daten.

Eingabe sind JSON-Dateien im Format der Strava-MCP-Tools (Werte mit
use_preferred_units=true, also km, km/h, Pace-Strings):

  --activities FILE   Liste von Aktivitäten (oder ein Objekt mit "activities")
                      aus list_activities / search_activities
  --profile FILE      Objekt mit optionalen Schlüsseln:
                        "athlete" -> get_athlete_profile
                        "zones"   -> get_athlete_zones
                        "streak"  -> get_active_streak
                        "bests"   -> get_athlete_best_efforts
  --date YYYY-MM-DD   Stand der Daten (Standard: heute). Liegt die neueste
                      Einheit später (z. B. Bali-Morgen), gilt deren Datum.
  --since YYYY-MM-DD  Ab diesem Tag (Ortszeit der Einheit) ersetzt die geholte
                      Liste die alte vollständig: Was auf Strava fehlt, wird
                      gelöscht. Davor bleibt alles, wie es ist. Die Liste muss
                      ab genau diesem Tag vollständig sein (alle Seiten).
  --force             mehr als 3 Löschungen auf einmal erlauben

Bestehende Aktivitäten werden anhand von Startzeit (Minute) + Sporttyp
erkannt und ersetzt, neue werden ergänzt. Alles vor commitDate (js/data.js)
wird ignoriert. Schutz beim Löschen: Liefert Strava ab --since gar nichts,
wird nichts gelöscht; mehr als 3 Löschungen nur mit --force. Jede gelöschte
Einheit steht in der Ausgabe.

Benennt Strava Felder um, fällt das auf: Fehlt im Profil eine Angabe, bleibt der
alte Wert und eine Zeile WARNUNG nennt sie. Haben die Einheiten keine Dauer oder
Distanz mehr, bricht das Skript ab, ohne etwas zu schreiben.
"""
import argparse
import datetime as dt
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "js" / "strava-data.js"
CONFIG = ROOT / "js" / "data.js"
PREFIX = "window.STRAVA = "

MAX_DELETE = 3   # mehr Löschungen auf einmal nur mit --force
ZONE_NAMES = {"ftp": "FTP", "hr": "Puls-Zonen", "power": "Watt-Zonen", "run": "Lauf-Zonen"}

RUN_LIKE = {"Run", "TrailRun", "VirtualRun", "Walk", "Hike"}
RIDE_LIKE = {"Ride", "VirtualRide", "GravelRide", "MountainBikeRide", "EBikeRide"}

BEST_LABELS = {
    "FastestMile": "1 Meile", "Fastest5k": "5 km", "Fastest10k": "10 km",
    "FastestHalfMarathon": "Halbmarathon", "FastestMarathon": "Marathon",
    "GreatestPower5s": "5 s", "GreatestPower1min": "1 min", "GreatestPower5min": "5 min",
    "GreatestPower20min": "20 min", "GreatestPower1hr": "1 h",
    "LongestActivity": "Längste Fahrt", "BiggestClimb": "Größter Anstieg",
}


def load_existing():
    if not OUT.exists():
        return {"snapshotDate": None, "athlete": {}, "zones": {}, "bests": {}, "activities": []}
    text = OUT.read_text(encoding="utf-8")
    start = text.index(PREFIX) + len(PREFIX)
    body = text[start:].rstrip().rstrip(";")
    return json.loads(body)


def commit_date():
    m = re.search(r'commitDate:\s*"(\d{4}-\d{2}-\d{2})"', CONFIG.read_text(encoding="utf-8"))
    return m.group(1) if m else "1970-01-01"


# Nur gym-relevante Zeilen aus Beschreibungen speichern (das Repo ist öffentlich –
# z. B. Namen von Trainingspartnern sollen nicht übernommen werden).
GYM_LINE = re.compile(
    r"\b(push|pull|legs?|leg day|legday|beine?|oberk(?:ö|oe)rper|upper(?:body)?|bankdr\w*|bench|lat|latzug|pulldown|beinpresse|leg press|beinstreck\w*)\b"
    r"|\d+\s*[x×*]\s*\d+|@\s*\w", re.I)


def gym_desc(desc):
    lines = [re.sub(r"\s*\b(mit|with)\b.*$", "", ln, flags=re.I).strip()   # „mit Max“ o. Ä. weglassen
             for ln in re.split(r"[\r\n]+", desc or "") if GYM_LINE.search(ln)]
    lines = [ln for ln in lines if ln]
    return " · ".join(lines)[:160]


def de_num(x, d=1):
    return f"{x:.{d}f}".replace(".", ",")


def convert_activity(a):
    s = a.get("summary", a)
    sport = a.get("sport_type") or a.get("sport")
    start = (a.get("start_local") or a.get("date"))[:16]
    km = float(s.get("distance") or 0)
    sec = int(round(float(s.get("moving_time") or 0)))
    elev = int(round(float(s.get("elevation_gain") or 0)))
    info = ""
    if sport == "Swim":
        info = s.get("avg_swim_pace_display", "")
    elif sport in RUN_LIKE and sport not in {"Hike", "Walk"}:
        info = s.get("avg_pace_display", "")
    elif sport in RIDE_LIKE and s.get("avg_speed"):
        info = f"{de_num(float(s['avg_speed']))} km/h"
    row = [start, sport, a.get("name", "").strip(), round(km, 2), sec, elev]
    desc = gym_desc(a.get("description")) if sport == "WeightTraining" else ""
    if info or desc:
        row.append(info)
    if desc:
        row.append(desc)   # Index 7: gym-relevanter Teil der Beschreibung
    return row


def fmt_watts(v):
    return f"{int(round(v))} W"


def fmt_dist(v, unit):
    if unit == "meters" and v >= 10000:
        return f"{round(v / 1000):,} km".replace(",", ".")
    return f"{round(v):,} m".replace(",", ".")


def convert_bests(raw):
    efforts = raw if isinstance(raw, list) else raw.get("efforts", [])
    run, bike = [], []
    for e in efforts:
        t, v, unit, date = e.get("best_effort_type"), e.get("value"), e.get("unit"), e.get("date")
        if t not in BEST_LABELS or v is None:
            continue
        label = BEST_LABELS[t]
        if e.get("sport") == "Run" and unit == "seconds":
            run.append([label, int(v), date])
        elif e.get("sport") == "Ride":
            val = fmt_watts(v) if unit == "watts" else fmt_dist(float(v), unit)
            bike.append([label, val, date])
    order = list(BEST_LABELS.values())
    run.sort(key=lambda r: order.index(r[0]))
    bike.sort(key=lambda r: order.index(r[0]))
    return {"run": run, "bike": bike}


def convert_zones(z):
    rng = lambda zs: [[x.get("min"), x.get("max")] for x in zs]
    out = {}
    if z.get("ftp"):
        out["ftp"] = z["ftp"]
    if z.get("heart_rate_zones"):
        out["hr"] = rng(z["heart_rate_zones"])
    if z.get("power_zones"):
        out["power"] = rng(z["power_zones"])
    if z.get("run_zones"):
        out["run"] = rng(z["run_zones"])
    return out


def apply_profile(data, p):
    """Übernimmt Gewicht, Serie, Zonen und Bestzeiten aus dem Profil in data.

    Fehlt eine abgefragte Angabe (Strava hat ein Feld umbenannt), bleibt der alte
    Wert stehen. Zurück kommt dafür eine Warnung, sonst fiele es nie auf.
    """
    missing = []
    ath = data.setdefault("athlete", {})
    if "athlete" in p:
        a = p["athlete"] or {}
        if a.get("weight"):
            ath["weightKg"] = a["weight"]
        else:
            missing.append("Gewicht")
        focus = a.get("current_focus") or {}
        if focus.get("open_text"):
            ath["focus"] = f"{focus.get('focus_type', '').strip()} – {focus['open_text']}".strip(" –")
    if "streak" in p:
        s = p["streak"] or {}
        weeks = s.get("streak_length", s.get("length"))   # hieß bis Anfang Dezember 2026 „length“
        if weeks is None:
            missing.append("Serie")
        else:
            ath["streakWeeks"] = weeks
    if "zones" in p:
        z = convert_zones(p["zones"] or {})
        missing += [name for key, name in ZONE_NAMES.items() if key not in z]
        data["zones"] = {**data.get("zones", {}), **z}
    if "bests" in p:
        new = convert_bests(p["bests"] or {})
        missing += [name for key, name in (("run", "Bestzeiten Laufen"), ("bike", "Bestwerte Rad")) if not new[key]]
        data["bests"] = {**data.get("bests", {}), **{k: v for k, v in new.items() if v}}
    if not missing:
        return []
    return [f"Strava-Antwort ohne {', '.join(missing)} – dort bleibt der alte Wert stehen. "
            "Vermutlich heißt das Feld jetzt anders: scripts/update_strava.py anpassen."]


def check_format(raw):
    """Hat keine einzige Einheit eine Dauer oder Distanz, heißt das Feld jetzt anders: nichts überschreiben."""
    acts = [a for a in raw if isinstance(a, dict)]
    gone = [f for f in ("moving_time", "distance") if acts and all((a.get("summary") or a).get(f) is None for a in acts)]
    if gone:
        sys.exit(f"FEHLER: Strava-Antwort ohne {' und '.join(gone)} – nichts geschrieben. scripts/update_strava.py anpassen.")


def merge(old, rows, since=None, force=False, cutoff="1970-01-01", max_delete=MAX_DELETE):
    """Führt die bisherigen Zeilen mit den neu geholten zusammen.

    Ohne since: ersetzen und ergänzen, nie löschen. Mit since: ab diesem Tag
    gilt nur, was Strava geliefert hat. Gibt (Aktivitäten, Bericht) zurück;
    der Bericht hat added, deleted, changed (alt, neu: andere Sportart bei
    gleicher Startzeit), held (zurückgehaltene Löschungen) und warnings.
    """
    rep = {"added": [], "deleted": [], "changed": [], "held": [], "warnings": []}
    byk = {(r[0], r[1]): r for r in old}
    new_keys = {(r[0], r[1]) for r in rows}
    drop = []
    if since:
        window = [r for r in old if r[0][:10] >= since]
        gone = [r for r in window if (r[0], r[1]) not in new_keys]
        if gone and not any(r[0][:10] >= since for r in rows):
            rep["warnings"].append(
                f"Strava lieferte ab {de_date(since)} keine Einheiten – nichts gelöscht "
                f"({len(gone)} Einheiten bleiben stehen). Abruf prüfen.")
        elif gone:
            by_start = {r[0]: r for r in rows}
            rep["changed"] = [(r, by_start[r[0]]) for r in gone if r[0] in by_start]
            missing = [r for r in gone if r[0] not in by_start]
            drop = [r for r, _ in rep["changed"]]
            if len(missing) > max_delete and not force:
                rep["held"] = missing
                rep["warnings"].append(
                    f"{len(missing)} Einheiten ab {de_date(since)} fehlen auf Strava – mehr als {max_delete}, "
                    "deshalb nichts gelöscht. Liste unten prüfen; stimmt sie, mit --force wiederholen.")
            else:
                rep["deleted"] = missing
                drop += missing
    for r in drop:
        byk.pop((r[0], r[1]), None)
    changed_new = {(nw[0], nw[1]) for _, nw in rep["changed"]}
    for r in rows:
        k = (r[0], r[1])
        if k not in byk and k not in changed_new and r[0][:10] >= cutoff:
            rep["added"].append(r)
        byk[k] = r
    acts = sorted((r for r in byk.values() if r[0][:10] >= cutoff), key=lambda r: r[0], reverse=True)
    return acts, rep


def snapshot_date(date, acts):
    """Stand der Daten: --date, oder das Datum der neuesten Einheit, wenn das später liegt (S8)."""
    newest = max((r[0][:10] for r in acts), default=date)
    return max(date, newest)


def de_date(ymd):
    return f"{ymd[8:10]}.{ymd[5:7]}.{ymd[:4]}"


def describe(r):
    return f"{de_date(r[0][:10])} {r[0][11:16]} · {r[1]} · {r[2]}"


def report_lines(rep):
    lines = [f"gelöscht (fehlt auf Strava): {describe(r)}" for r in rep["deleted"]]
    lines += [f"Sportart geändert: {de_date(o[0][:10])} {o[0][11:16]} · {o[1]} → {nw[1]} · {nw[2]}"
              for o, nw in rep["changed"]]
    lines += [f"WARNUNG: {w}" for w in rep["warnings"]]
    lines += [f"  würde löschen: {describe(r)}" for r in rep["held"]]
    return lines


def write(data):
    acts = data.pop("activities")
    head = "".join(f'  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)},\n' for k, v in data.items())
    lines = ",\n".join("    " + json.dumps(a, ensure_ascii=False) for a in acts)
    OUT.write_text(
        "/* Automatisch erzeugt von scripts/update_strava.py – nicht von Hand bearbeiten. */\n"
        + PREFIX + "{\n" + head + '  "activities": [\n' + lines + "\n  ]\n};\n",
        encoding="utf-8",
    )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--activities")
    ap.add_argument("--profile")
    ap.add_argument("--date", default=dt.date.today().isoformat())
    ap.add_argument("--at", help="Zeitpunkt des Abrufs (ISO mit Zeitzone); Standard: jetzt in UTC")
    ap.add_argument("--since", type=dt.date.fromisoformat,
                    help="ab diesem Tag ersetzt die geholte Liste die alte vollständig (Löschungen)")
    ap.add_argument("--force", action="store_true", help=f"mehr als {MAX_DELETE} Löschungen erlauben")
    args = ap.parse_args()
    since = args.since.isoformat() if args.since else None

    data = load_existing()
    cutoff = commit_date()
    before = len(data["activities"])
    rep = None

    if args.activities:
        raw = json.loads(pathlib.Path(args.activities).read_text(encoding="utf-8"))
        if isinstance(raw, dict):
            raw = raw.get("activities", [])
        check_format(raw)
        rows = [a if isinstance(a, list) else convert_activity(a) for a in raw]
        data["activities"], rep = merge(data["activities"], rows, since, args.force, cutoff)
    elif since:
        print("WARNUNG: --since ohne --activities – nichts gelöscht.")
    data["activities"].sort(key=lambda r: r[0], reverse=True)

    warnings = apply_profile(data, json.loads(pathlib.Path(args.profile).read_text(encoding="utf-8"))) if args.profile else []

    data["snapshotDate"] = snapshot_date(args.date, data["activities"])
    # Genauer Zeitpunkt des Abrufs mit Zeitzone (wie "updated" bei Garmin) – daran erkennt die Website veraltete Daten
    at = args.at or dt.datetime.now(dt.timezone.utc).isoformat(timespec="minutes")
    data = {"snapshotDate": data["snapshotDate"], "snapshotAt": at, **{k: v for k, v in data.items() if k not in ("snapshotDate", "snapshotAt")}}
    n = len(data["activities"])
    write(data)
    for line in (report_lines(rep) if rep else []) + [f"WARNUNG: {w}" for w in warnings]:
        print(line)
    extra = f", {len(rep['added'])} neu, {len(rep['deleted'])} gelöscht" if rep else ""
    print(f"strava-data.js: {n} Aktivitäten ({n - before:+d}{extra}), Stand {data['snapshotDate']} ({at})")


if __name__ == "__main__":
    sys.exit(main())
