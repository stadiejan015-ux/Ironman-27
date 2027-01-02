#!/usr/bin/env python3
"""Tests für scripts/update_strava.py (Zusammenführen, Löschen mit --since, Stand-Datum).

Ausführen mit: python3 tests/update_strava_test.py
Die Tests schreiben nur in ein temporäres Verzeichnis, nie in js/strava-data.js.
"""
import contextlib
import io
import json
import pathlib
import sys
import tempfile

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "scripts"))
import update_strava as us  # noqa: E402

n = 0


def test(name, fn):
    global n
    fn()
    n += 1
    print("✓", name)


def row(start, sport="Run", name="Lauf", km=5.0):
    return [start, sport, name, km, 1800, 10]


OLD = [
    row("2026-12-04T17:11", "VirtualRide", "Zwift - Big Ring", 49.4),
    row("2026-12-02T19:03", "VirtualRide", "Zwift - Volcano"),
    row("2026-12-02T18:21", "VirtualRide", "Zwift - Watopia"),
    row("2026-11-30T18:38", "VirtualRide", "Zwift - Makuri"),
    row("2026-11-25T07:00", "Run", "Morgenlauf"),
    row("2026-11-10T18:18", "VirtualRide", "Zwift - alt"),      # vor --since
    row("2026-08-14T09:00", "Swim", "Freiwasser"),
]


def keys(acts):
    return [(r[0], r[1]) for r in acts]


def t_since_deletes_only_window():
    new = [row("2026-12-04T17:11", "VirtualRide", "Zwift - Big Ring", 49.4),
           row("2026-11-30T18:38", "VirtualRide", "Zwift - Makuri"),
           row("2026-11-25T07:00", "Run", "Morgenlauf")]
    acts, rep = us.merge(OLD, new, since="2026-11-21")
    # die beiden Fahrten vom 02.12. fehlen auf Strava → weg
    assert ("2026-12-02T19:03", "VirtualRide") not in keys(acts)
    assert ("2026-12-02T18:21", "VirtualRide") not in keys(acts)
    # älter als --since bleibt, obwohl nicht in der neuen Liste
    assert ("2026-11-10T18:18", "VirtualRide") in keys(acts)
    assert ("2026-08-14T09:00", "Swim") in keys(acts)
    assert len(acts) == 5
    assert [r[0] for r in rep["deleted"]] == ["2026-12-02T19:03", "2026-12-02T18:21"]
    assert rep["warnings"] == []
    # neueste zuerst
    assert [r[0] for r in acts] == sorted((r[0] for r in acts), reverse=True)


def t_late_upload_is_added():
    # nachträglich hochgeladen (z. B. Wanderung vom 14.08.) → kommt dazu, nichts gelöscht
    new = [r for r in OLD] + [row("2026-08-14T08:00", "Hike", "Wanderung am Morgen", 7.2)]
    acts, rep = us.merge(OLD, new, since="2026-06-27")
    assert ("2026-08-14T08:00", "Hike") in keys(acts)
    assert len(acts) == len(OLD) + 1
    assert rep["deleted"] == [] and [r[1] for r in rep["added"]] == ["Hike"]


def t_sport_change_replaces():
    old = [row("2026-12-02T18:21", "Ride", "Abendrunde"), row("2026-11-25T07:00")]
    new = [row("2026-12-02T18:21", "VirtualRide", "Abendrunde"), row("2026-11-25T07:00")]
    acts, rep = us.merge(old, new, since="2026-11-21")
    assert keys(acts) == [("2026-12-02T18:21", "VirtualRide"), ("2026-11-25T07:00", "Run")]
    assert rep["deleted"] == []                      # zählt nicht als Löschung
    assert [(o[1], nw[1]) for o, nw in rep["changed"]] == [("Ride", "VirtualRide")]
    # ohne --since wie bisher: der alte Eintrag bleibt zusätzlich stehen
    acts2, _ = us.merge(old, new)
    assert len(acts2) == 3


def t_empty_list_keeps_everything():
    acts, rep = us.merge(OLD, [], since="2026-11-21")
    assert keys(acts) == keys(OLD)
    assert rep["deleted"] == []
    assert len(rep["warnings"]) == 1 and "nichts gelöscht" in rep["warnings"][0]
    # nur ältere Einheiten geliefert → für den Zeitraum ebenfalls leer
    acts, rep = us.merge(OLD, [row("2026-11-10T18:18", "VirtualRide", "Zwift - alt")], since="2026-11-21")
    assert keys(acts) == keys(OLD) and len(rep["warnings"]) == 1


def t_more_than_three_needs_force():
    new = [row("2026-11-25T07:00", "Run", "Morgenlauf")]   # 4 Fahrten ab 21.11. fehlen
    acts, rep = us.merge(OLD, new, since="2026-11-21")
    assert keys(acts) == keys(OLD), "ohne --force darf nichts gelöscht werden"
    assert rep["deleted"] == [] and len(rep["held"]) == 4
    assert len(rep["warnings"]) == 1 and "--force" in rep["warnings"][0]
    acts, rep = us.merge(OLD, new, since="2026-11-21", force=True)
    assert len(acts) == 3 and len(rep["deleted"]) == 4 and rep["warnings"] == []
    # genau 3 Löschungen gehen ohne --force
    acts, rep = us.merge(OLD, new + [row("2026-12-04T17:11", "VirtualRide", "Zwift - Big Ring", 49.4)], since="2026-11-21")
    assert len(rep["deleted"]) == 3 and rep["warnings"] == []


def t_without_since_as_before():
    new = [row("2026-12-05T09:04", "WeightTraining", "Push", 0.0), row("2026-11-25T07:00", "Run", "Morgenlauf neu")]
    acts, rep = us.merge(OLD, new)
    assert len(acts) == len(OLD) + 1                     # nichts gelöscht, eins neu
    assert [r[2] for r in acts if r[0] == "2026-11-25T07:00"] == ["Morgenlauf neu"]   # ersetzt
    assert rep["deleted"] == [] and rep["warnings"] == []
    # Einheiten vor commitDate fallen weiter weg
    acts, _ = us.merge(OLD, new, cutoff="2026-11-01")
    assert all(r[0] >= "2026-11-01" for r in acts)


def t_snapshot_date():
    acts = [row("2026-12-06T07:10"), row("2026-12-05T09:04")]
    assert us.snapshot_date("2026-12-05", acts) == "2026-12-06"   # Lauf in Bali am Morgen, Update nach dt. Datum
    assert us.snapshot_date("2026-12-07", acts) == "2026-12-07"
    assert us.snapshot_date("2026-12-05", []) == "2026-12-05"


def run_cli(tmp, argv):
    out = io.StringIO()
    old_argv = sys.argv
    sys.argv = ["update_strava.py", *argv]
    try:
        with contextlib.redirect_stdout(out):
            us.main()
    finally:
        sys.argv = old_argv
    text = (tmp / "strava-data.js").read_text(encoding="utf-8")
    data = json.loads(text[text.index(us.PREFIX) + len(us.PREFIX):].rstrip().rstrip(";"))
    return out.getvalue(), data


def t_cli():
    with tempfile.TemporaryDirectory() as d:
        tmp = pathlib.Path(d)
        us.OUT, us.CONFIG = tmp / "strava-data.js", tmp / "data.js"
        us.CONFIG.write_text('commitDate: "2026-06-27",\n', encoding="utf-8")
        us.write({"snapshotDate": "2026-12-04", "snapshotAt": "x", "athlete": {}, "zones": {}, "bests": {},
                  "activities": [list(r) for r in OLD]})
        acts = tmp / "acts.json"
        api = lambda start, sport, name: {"name": name, "sport_type": sport, "start_local": start + ":00",
                                          "summary": {"distance": 10, "moving_time": 1800, "elevation_gain": 5}}
        acts.write_text(json.dumps({"activities": [
            api("2026-12-06T07:10", "Run", "Früher Lauf"),
            api("2026-12-04T17:11", "VirtualRide", "Zwift - Big Ring"),
            api("2026-11-30T18:38", "VirtualRide", "Zwift - Makuri"),
            api("2026-11-25T07:00", "Run", "Morgenlauf"),
        ]}), encoding="utf-8")
        text, data = run_cli(tmp, ["--activities", str(acts), "--date", "2026-12-05", "--since", "2026-11-21",
                                   "--at", "2026-12-05T04:40+00:00"])
        assert len(data["activities"]) == 6
        assert ("2026-12-02T18:21", "VirtualRide") not in keys(data["activities"])
        assert ("2026-11-10T18:18", "VirtualRide") in keys(data["activities"])
        # jede gelöschte Einheit steht mit Datum, Sportart und Name in der Ausgabe
        assert "02.12.2026 18:21" in text and "VirtualRide" in text and "Zwift - Watopia" in text
        assert "02.12.2026 19:03" in text and "Zwift - Volcano" in text
        assert data["snapshotDate"] == "2026-12-06"          # S8: neueste Einheit liegt nach --date
        # ohne --since: nichts gelöscht
        us.write({"snapshotDate": "2026-12-04", "snapshotAt": "x", "athlete": {}, "zones": {}, "bests": {},
                  "activities": [list(r) for r in OLD]})
        text, data = run_cli(tmp, ["--activities", str(acts), "--date", "2026-12-07", "--at", "2026-12-07T04:40+00:00"])
        assert len(data["activities"]) == len(OLD) + 1
        assert "gelöscht (fehlt" not in text and "0 gelöscht" in text
        assert data["snapshotDate"] == "2026-12-07"


# Antworten der Strava-Tools, so wie sie heute aussehen (gekürzt)
PROFILE = {
    "athlete": {"id": 1, "weight": 73, "weight_display": "73.0 kg"},
    "zones": {"ftp": 286, "heart_rate_zones": [{"zone": 1, "min": 0, "max": 134}], "power_zones": [{"zone": 1, "min": 0, "max": 157}],
              "run_zones": [{"zone": 1, "min": 0, "max": 2.808}]},
    "streak": {"period": "Weekly", "end_date": "2026-12-20", "streak_length": 71, "streak_status": "Pending"},
    "bests": {"efforts": [{"sport": "Run", "best_effort_type": "Fastest10k", "value": 2945, "unit": "seconds", "date": "2026-07-19"},
                          {"sport": "Ride", "best_effort_type": "GreatestPower20min", "value": 240, "unit": "watts", "date": "2026-04-14"}]},
}


def stored():
    return {"athlete": {"weightKg": 72, "streakWeeks": 69}, "zones": {"ftp": 280, "run": [[0, 2.7]]},
            "bests": {"run": [["10 km", 3000, "2026-05-01"]], "bike": [["20 min", "230 W", "2026-01-01"]]}}


def t_profile():
    d = stored()
    assert us.apply_profile(d, PROFILE) == []
    assert d["athlete"] == {"weightKg": 73, "streakWeeks": 71}
    assert d["zones"]["ftp"] == 286 and d["zones"]["run"] == [[0, 2.808]]
    assert d["bests"] == {"run": [["10 km", 2945, "2026-07-19"]], "bike": [["20 min", "240 W", "2026-04-14"]]}
    # früherer Name des Feldes
    d = stored()
    assert us.apply_profile(d, {"streak": {"length": 70}}) == [] and d["athlete"]["streakWeeks"] == 70
    # nicht abgefragt: kein Hinweis, alles bleibt
    d = stored()
    assert us.apply_profile(d, {}) == [] and d == stored()


def t_profile_renamed_fields():
    # Strava benennt Felder um: alter Wert bleibt, aber nie still
    d = stored()
    warn = us.apply_profile(d, {"athlete": {"mass": 73}, "streak": {"weeks": 71}, "zones": {"ftp": 286},
                                "bests": {"efforts": [{"sport": "Run", "best_effort_type": "Best10k", "value": 2945, "unit": "seconds"}]}})
    assert d["athlete"] == {"weightKg": 72, "streakWeeks": 69} and d["bests"] == stored()["bests"]
    assert d["zones"] == {"ftp": 286, "run": [[0, 2.7]]}
    assert len(warn) == 1
    for word in ("Gewicht", "Serie", "Puls-Zonen", "Lauf-Zonen", "Bestzeiten Laufen", "Bestwerte Rad"):
        assert word in warn[0], word
    assert "FTP" not in warn[0]


def t_cli_format():
    with tempfile.TemporaryDirectory() as d:
        tmp = pathlib.Path(d)
        us.OUT, us.CONFIG = tmp / "strava-data.js", tmp / "data.js"
        us.CONFIG.write_text('commitDate: "2026-06-27",\n', encoding="utf-8")
        us.write({"snapshotDate": "2026-12-04", "snapshotAt": "x", **stored(), "activities": [list(r) for r in OLD]})
        prof, acts = tmp / "profile.json", tmp / "acts.json"
        # Serie ohne Zahl: Zeile „WARNUNG“ in der Ausgabe, alter Wert bleibt
        prof.write_text(json.dumps({**PROFILE, "streak": {"weeks": 71}}), encoding="utf-8")
        text, data = run_cli(tmp, ["--profile", str(prof), "--date", "2026-12-25"])
        assert "WARNUNG: " in text and "Serie" in text and data["athlete"]["streakWeeks"] == 69
        # Dauer heißt anders: nichts überschreiben (sonst stünden 14 Tage lang 0 Minuten da)
        before = us.OUT.read_text(encoding="utf-8")
        acts.write_text(json.dumps([{"name": "Lauf", "sport_type": "Run", "start_local": "2026-11-25T07:00:00",
                                     "summary": {"distance": 5, "time_moving": 1800, "elevation_gain": 5}}]), encoding="utf-8")
        try:
            run_cli(tmp, ["--activities", str(acts), "--date", "2026-12-25", "--since", "2026-11-21"])
        except SystemExit as e:
            assert "moving_time" in str(e) and "nichts geschrieben" in str(e)
        else:
            raise AssertionError("ohne Dauer darf nichts geschrieben werden")
        assert us.OUT.read_text(encoding="utf-8") == before


def t_gym_desc():
    # Oberkörper und Beinstrecker sind gym-relevant wie Push/Pull/Legs (Zeilen ohne Zahlen bleiben sonst weg)
    assert us.gym_desc("Oberkörper") == "Oberkörper"
    assert us.gym_desc("Upper body") == "Upper body"
    for w in ("upper", "UPPER", "Upperbody", "UPPERBODY"):
        assert us.gym_desc(w) == w, w
    assert us.gym_desc("Beinstrecker") == "Beinstrecker"
    assert us.gym_desc("Leg extension") == "Leg extension"
    assert us.gym_desc("Legs 4x10x200\nBeinstrecker 3x12x60 mit Max\nSchön war's") == "Legs 4x10x200 · Beinstrecker 3x12x60"
    assert us.gym_desc("Erste mal wieder sport seit 2 wochen") == ""


for name, fn in [
    ("Beschreibung: nur gym-relevante Zeilen, auch Oberkörper und Beinstrecker", t_gym_desc),
    ("--since löscht fehlende Einheiten ab dem Datum, ältere bleiben", t_since_deletes_only_window),
    ("Nachträglich hochgeladene Einheit kommt dazu", t_late_upload_is_added),
    ("Geänderte Sportart ersetzt statt zu doppeln", t_sport_change_replaces),
    ("Leere Liste für den Zeitraum: nichts gelöscht, Warnung", t_empty_list_keeps_everything),
    ("Mehr als 3 Löschungen nur mit --force", t_more_than_three_needs_force),
    ("Ohne --since wie bisher", t_without_since_as_before),
    ("Stand-Datum = neueste Einheit, wenn später (S8)", t_snapshot_date),
    ("Aufruf mit --since: Datei, Ausgabe, Stand", t_cli),
    ("Profil: Gewicht, Serie, Zonen und Bestzeiten aus der heutigen Strava-Antwort", t_profile),
    ("Umbenannte Felder: alter Wert bleibt, eine Warnung nennt sie", t_profile_renamed_fields),
    ("Aufruf: Warnung in der Ausgabe, ohne Dauer wird nichts geschrieben", t_cli_format),
]:
    test(name, fn)

print(f"{n} Tests bestanden")
