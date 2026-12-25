/*
 * js/data.js für Tests mit fest erwarteten Zahlen: der Stand vom 25.12.2026, ohne die Angaben, die der Besitzer später nennt
 * (FTP- und CSS-Test, Datum des Marathons, Startzeit, neue Zielzeiten). So bleibt „Alle Tests“ grün, wenn eine davon in
 * js/data.js dazukommt. Die echten Einträge prüft tests/data.test.js. Plan-Regeln (Phasen, Stunden, Vorlage) kommen immer
 * aus js/data.js: Ändern sie sich, gehören neue erwartete Zahlen in die Tests.
 */
"use strict";
const fs = require("fs");
const path = require("path");

// Ohne Zugriff nach außen: tests/browser/abnahme.mjs hängt diese Funktion als Text an js/data.js an.
function apply(T) {
  T.prediction.bike.ftpTests = [{ date: "2026-10-24", ftp: 286, note: "Ramp-Test Zwift" }];
  T.prediction.swim.cssTests = [];
  T.season.events = T.season.events.map((e) => (e.type === "training" ? { ...e, date: null } : e));
  T.racePlan.start = null;
  T.goals = { swim: "1:25:00", t1: "0:06:00", bike: "5:15:00", t2: "0:04:00", run: "4:50:00" };
  return T;
}

function training() {
  const w = {};
  new Function("window", fs.readFileSync(path.join(__dirname, "..", "js", "data.js"), "utf8"))(w);
  return w.TRAINING;
}
const stand = () => apply(training());

module.exports = { training, stand, apply };
