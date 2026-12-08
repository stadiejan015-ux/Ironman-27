#!/usr/bin/env python3
"""Tests für scripts/update_garmin.py (nur reine Funktionen, ohne Garmin-Zugang).

Ausführen mit: python3 tests/update_garmin_test.py
"""
import datetime as dt
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "scripts"))
import update_garmin as ug  # noqa: E402

n = 0


def test(name, fn):
    global n
    fn()
    n += 1
    print("✓", name)


def act(local, gmt):
    return {"startTimeLocal": local, "startTimeGMT": gmt}


H = dt.timedelta(hours=1)


def t_offset():
    # Bali: Ortszeit 8 Stunden vor der Weltzeit
    assert ug.tz_offset([act("2026-11-13 15:26:36", "2026-11-13 07:26:36")]) == 8 * H
    # Deutschland im Winter: +1 Stunde
    assert ug.tz_offset([act("2026-10-11 09:00:00", "2026-10-11 08:00:00")]) == 1 * H
    # westlich von Greenwich: negative Verschiebung
    assert ug.tz_offset([act("2026-03-01 07:00:00", "2026-03-01 12:00:00")]) == -5 * H
    # Schreibweise mit „T“ und halbe Stunden (Indien +5:30)
    assert ug.tz_offset([act("2026-02-01T10:30:00", "2026-02-01T05:00:00")]) == dt.timedelta(hours=5, minutes=30)


def t_newest_wins():
    acts = [act("2026-10-11 09:00:00", "2026-10-11 08:00:00"),      # zu Hause
            act("2026-11-13 15:26:36", "2026-11-13 07:26:36"),      # neueste: Bali
            act("2026-10-27 20:00:00", "2026-10-27 16:00:00")]      # unterwegs
    assert ug.tz_offset(acts) == 8 * H


def t_fallback():
    assert ug.tz_offset([]) == dt.timedelta(0)
    assert ug.tz_offset(None) == dt.timedelta(0)
    assert ug.tz_offset([{"startTimeLocal": "2026-11-13 15:26:36"}]) == dt.timedelta(0)     # ohne Weltzeit
    assert ug.tz_offset([act("kaputt", "2026-11-13 07:26:36")]) == dt.timedelta(0)
    assert ug.tz_offset([act("2026-11-15 15:00:00", "2026-11-13 07:00:00")]) == dt.timedelta(0)  # 56 h: unplausibel
    # eine kaputte Einheit stört die anderen nicht
    assert ug.tz_offset([act("kaputt", "kaputt"), act("2026-11-13 15:26:36", "2026-11-13 07:26:36")]) == 8 * H


def t_local_today():
    utc = lambda s: dt.datetime.fromisoformat(s)
    # Der Fehler vom 13./14.11.: Lauf um 23:53 Uhr Weltzeit = 07:53 Uhr in Bali am 14.11.
    assert ug.local_today(utc("2026-11-13T23:53:00"), 8 * H) == dt.date(2026, 11, 14)
    assert ug.local_today(utc("2026-11-13T15:59:00"), 8 * H) == dt.date(2026, 11, 13)   # 23:59 Uhr in Bali
    assert ug.local_today(utc("2026-11-13T16:00:00"), 8 * H) == dt.date(2026, 11, 14)   # Mitternacht in Bali
    assert ug.local_today(utc("2026-11-14T07:02:00"), 8 * H) == dt.date(2026, 11, 14)
    # ohne Verschiebung bleibt es beim bisherigen Verhalten (Weltzeit)
    assert ug.local_today(utc("2026-11-13T23:53:00"), dt.timedelta(0)) == dt.date(2026, 11, 13)
    # westlich: um 02:00 Uhr Weltzeit ist es dort noch der Vortag
    assert ug.local_today(utc("2026-03-02T02:00:00"), -5 * H) == dt.date(2026, 3, 1)


def t_parsers_still_work():
    # bestehende Auswertung bleibt unverändert
    assert ug.parse_summary({"restingHeartRate": 47, "totalSteps": 2483, "averageStressLevel": -1})["stressAvg"] is None
    assert ug.parse_body({"dateWeightList": [{"weight": 73900, "bodyFat": 13.4}]}) == {"weight": 73.9, "bodyFat": 13.4}
    assert ug.merge({"a": None, "b": 1}, {"a": 2, "b": 3}) == {"a": 2, "b": 1}


def t_kcal_days():
    # Ausschnitt einer Antwort von get_user_summary (Feldnamen wie in garminconnect, DailyStats)
    s = {"restingHeartRate": 47, "totalSteps": 8123, "bmrKilocalories": 1745.0, "activeKilocalories": 912.0,
         "totalKilocalories": 2657.0, "wellnessKilocalories": 2657.0, "consumedKilocalories": None}
    p = ug.parse_summary(s)
    assert (p["bmrKcal"], p["activeKcal"], p["totalKcal"]) == (1745, 912, 2657), p
    assert "consumedKcal" not in p   # gegessene Kalorien gehören nicht dazu
    q = ug.parse_summary({"restingHeartRate": 47})
    assert q["bmrKcal"] is None and q["activeKcal"] is None and q["totalKcal"] is None


def t_load_kcal_hr():
    a = {"activityId": 21232707772, "startTimeLocal": "2026-12-05 09:04:15", "activityType": {"typeKey": "strength_training"},
         "movingDuration": 3733.2, "activityTrainingLoad": 42.5, "calories": 360.0, "averageHR": 118.0}
    assert ug.parse_load(a) == {"id": "21232707772", "start": "2026-12-05T09:04", "type": "strength_training", "sec": 3733,
                                "load": 42.5, "kcal": 360, "hr": True}, ug.parse_load(a)
    swim = {"activityId": 1, "startTimeLocal": "2026-10-07 07:00:00", "activityType": {"typeKey": "lap_swimming"},
            "duration": 2700, "activityTrainingLoad": 0.0, "calories": 251.4, "averageHR": None}
    assert (ug.parse_load(swim)["kcal"], ug.parse_load(swim)["hr"]) == (251, False)
    none = {"activityId": 2, "startTimeLocal": "2026-10-07 18:00:00", "activityType": {"typeKey": "running"}, "duration": 1800}
    assert (ug.parse_load(none)["kcal"], ug.parse_load(none)["hr"]) == (None, False)


def entry(i, start, typ="running"):
    return {"id": i, "start": start, "type": typ, "sec": 1800, "load": 10.0}


def garmin(i, start, typ="running"):
    return {"activityId": int(i), "startTimeLocal": start.replace("T", " ") + ":00", "activityType": {"typeKey": typ}}


WIN = {"loads": "2026-11-23", "activities": "2026-11-23"}


def t_deleted():
    data = {
        "loads": [entry("1", "2026-11-20T08:00"),                       # älter als der abgefragte Zeitraum
                  entry("2", "2026-12-01T08:00"),                       # noch in Garmin
                  entry("3", "2026-12-03T19:00", "virtual_ride")],      # in Garmin gelöscht (Zwift)
        "activities": [{"id": "4", "start": "2026-12-02T09:00", "type": "strength_training", "name": "Push", "desc": "", "sec": 3600},
                       {"id": "5", "start": "2026-12-04T09:00", "type": "strength_training", "name": "Pull", "desc": "", "sec": 3600}],
    }
    acts = [garmin("2", "2026-12-01T08:00"), garmin("4", "2026-12-02T09:00", "strength_training")]
    ids, warn = ug.garmin_deletions(data, acts, WIN)
    assert ids == {"3", "5"} and warn is None, (ids, warn)
    ug.drop_deleted(data, ids)
    assert [x["id"] for x in data["loads"]] == ["1", "2"]
    assert [x["id"] for x in data["activities"]] == ["4"]
    # Rand: Einheiten am ersten Tag des Zeitraums bleiben (Zeitzonen), ebenso alles davor
    edge = {"loads": [entry("7", "2026-11-23T06:00"), entry("8", "2026-11-22T20:00")], "activities": []}
    assert ug.garmin_deletions(edge, [garmin("2", "2026-12-01T08:00")], WIN) == (set(), None)


def t_deleted_guard():
    data = {"loads": [entry(str(i), f"2026-12-0{i}T08:00") for i in range(1, 7)], "activities": []}
    # leere oder fehlgeschlagene Antwort löscht nichts
    assert ug.garmin_deletions(data, [], WIN) == (set(), None)
    assert ug.garmin_deletions(data, None, WIN) == (set(), None)
    # mehr als 5 auf einmal: nichts löschen, Warnung mit den Einheiten
    ids, warn = ug.garmin_deletions(data, [garmin("99", "2026-12-07T08:00")], WIN)
    assert ids == set() and warn and warn.startswith("WARNUNG") and "würde löschen" in warn and "2026-12-01T08:00" in warn, warn
    # genau 5: wird gelöscht
    five = {"loads": data["loads"][:5], "activities": []}
    ids, warn = ug.garmin_deletions(five, [garmin("99", "2026-12-07T08:00")], WIN)
    assert ids == {"1", "2", "3", "4", "5"} and warn is None
    # dieselbe Einheit in loads und activities zählt einmal
    both = {"loads": [entry("5", "2026-12-04T09:00", "strength_training")],
            "activities": [{"id": "5", "start": "2026-12-04T09:00", "type": "strength_training", "name": "Pull", "desc": "", "sec": 3600}]}
    assert ug.garmin_deletions(both, [garmin("99", "2026-12-07T08:00")], WIN) == ({"5"}, None)


test("Zeitverschiebung aus der Garmin-Aktivität (Ortszeit − Weltzeit)", t_offset)
test("Die neueste Aktivität bestimmt die Zeitzone", t_newest_wins)
test("Ohne brauchbare Aktivität: keine Verschiebung (Weltzeit wie bisher)", t_fallback)
test("Heutiges Datum am Ort des Nutzers, nicht in Weltzeit", t_local_today)
test("Auswertung der Tageswerte unverändert", t_parsers_still_work)
test("Tageswerte: Grundumsatz, aktive und gesamte Kalorien", t_kcal_days)
test("Einheiten (loads): kcal und ob ein Puls aufgezeichnet wurde", t_load_kcal_hr)
test("In Garmin gelöschte Einheit verschwindet im abgefragten Zeitraum, ältere bleiben", t_deleted)
test("Schutz: leere oder fehlerhafte Antwort löscht nichts, mehr als 5 auf einmal nur Warnung", t_deleted_guard)
print(f"\n{n} Tests bestanden.")
