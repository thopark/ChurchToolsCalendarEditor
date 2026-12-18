# ChurchTools Kalendereditor

Angular-Anwendung zum Laden und Bearbeiten von ChurchTools-Kalendereinträgen. Die Oberfläche und Bedienelemente sind auf Deutsch; das UI basiert auf Angular Material.

## Starten

```bash
npm install
npm start
```

Öffne anschließend die von Angular CLI angezeigte lokale Adresse. Benötigt werden Node.js `^20.19.0 || ^22.12.0 || ^24.0.0` und npm. Das Projekt verwendet Angular 22.

## ChurchTools verbinden

In den Einstellungen die ChurchTools-Basisadresse ohne `/api` sowie einen persönlichen Login-Token eintragen. Der Token wird in `sessionStorage` und die Basisadresse in `localStorage` des Browsers abgelegt. Die Anwendung sendet den Token mit dem ChurchTools-REST-API-Header `Authorization: Login …`.

Bei einer ChurchTools-Installation auf einer anderen Domain muss die lokale Adresse der Anwendung in ChurchTools unter **Systemeinstellungen → Integrationen → Cross-Origin Resource Sharing** freigegeben sein. Der Token benötigt Leserechte für Kalender und die Berechtigung, die betroffenen Termine zu bearbeiten.

## API

Kalender werden über `/api/calendars` gelesen, Termine über `/api/calendars/appointments` geladen und über `/api/calendars/{calendarId}/appointments/{appointmentId}` gespeichert. Die Endpunkte für Schlagwörter und Adressen werden zusätzlich zur Laufzeit abgefragt.

## Live-API-Prüfung

In PowerShell aus diesem Verzeichnis `.\tools\run-churchtools-api-smoke.ps1` starten. Die Basis-URL wird normal eingegeben; PowerShell verbirgt die Token-Eingabe. Der Prüfer liest Kalender, Termin-Schlagwörter, Adressvorschläge und Termine. Wenn ein Termin vorhanden ist, schreibt er dessen unveränderte Felder und Tag-IDs zurück und liest sie erneut. Der Bericht enthält nur Statuscodes, Trefferzahlen und Feldnamen. Den Bericht `tools/churchtools-api-smoke-report.json` kannst du zur Auswertung weitergeben.