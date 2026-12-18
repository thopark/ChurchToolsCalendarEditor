import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatSnackBar } from '@angular/material/snack-bar';
import { firstValueFrom, finalize, timeout } from 'rxjs';
import { AppointmentsTableComponent } from './components/appointments-table/appointments-table.component';
import { CalendarFilterComponent } from './components/calendar-filter/calendar-filter.component';
import { SettingsDialogComponent } from './components/settings-dialog/settings-dialog.component';
import { AppIconComponent } from './components/app-icon/app-icon.component';
import { AppointmentFilter, CalendarItem, ChurchToolsSettings, Choice, EventItem } from './models/churchtools.models';
import { ChurchToolsApiService } from './services/churchtools-api.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, MatButtonModule, AppIconComponent, AppointmentsTableComponent, CalendarFilterComponent, SettingsDialogComponent],
  templateUrl: './app.component.html'
})
export class AppComponent implements OnInit {
  private readonly filterStorageKey = 'churchtools-calendar-editor.filters';
  readonly api = inject(ChurchToolsApiService);
  private readonly snackBar = inject(MatSnackBar);

  readonly settingsOpen = signal(false);
  readonly calendars = signal<CalendarItem[]>([]);
  readonly tags = signal<Choice[]>([]);
  readonly events = signal<EventItem[]>([]);
  readonly filterText = signal('');
  readonly appointmentsLoaded = signal(false);
  readonly visibleEvents = computed(() => {
    const query = this.filterText().trim().toLocaleLowerCase();
    if (!query) return this.events();
    return this.events().filter(event =>
      [event.title, event.subtitle, event.description].some(value => value.toLocaleLowerCase().includes(query))
    );
  });
  readonly selectedCalendarIds = signal<(number | string)[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly dirty = signal(false);
  readonly savedRevision = signal(0);
  readonly error = signal('');

  startDate = this.toDateInput(new Date());
  endDate = this.toDateInput(new Date(Date.now() + 180 * 86400000));
  private readonly dirtyEvents = new Set<EventItem>();
  private storedCalendarIds?: (number | string)[];

  ngOnInit(): void {
    this.restoreFilterSettings();
    if (this.api.isConfigured()) this.loadOptions();
    else this.settingsOpen.set(true);
  }

  saveSettings(settings: ChurchToolsSettings): void {
    if (!this.api.configure(settings.baseUrl, settings.token)) {
      this.error.set('Bitte Basis-URL und Login-Token eingeben.');
      return;
    }
    this.error.set('');
    this.settingsOpen.set(false);
    this.loadOptions();
  }

  loadOptions(): void {
    if (!this.api.isConfigured()) return;
    this.error.set('');
    this.api.getCalendars().subscribe({
      next: calendars => {
        this.calendars.set(calendars);
        const selected = this.storedCalendarIds
          ? calendars.filter(calendar => this.storedCalendarIds?.includes(calendar.id)).map(calendar => calendar.id)
          : calendars.map(calendar => calendar.id);
        this.selectedCalendarIds.set(selected);
        this.persistFilterSettings();
      },
      error: err => this.showError(err)
    });
    this.api.getAvailableAppointmentTags().subscribe({
      next: tags => this.tags.set(tags),
      error: err => this.showError(err)
    });
  }

  updateEvents(): void {
    if (!this.api.isConfigured()) {
      this.settingsOpen.set(true);
      return;
    }

    this.loading.set(true);
    this.error.set('');
    const filter: AppointmentFilter = {
      calendarIds: this.selectedCalendarIds(),
      startDate: this.startDate,
      endDate: this.endDate
    };

    this.api.getAppointments(filter).pipe(
      timeout({ first: 30000 }),
      finalize(() => this.loading.set(false))
    ).subscribe({
      next: events => {
        try {
          const byAppointment = new Map<string, EventItem>();
          for (const event of events) byAppointment.set(`${event.calendarId}:${event.id}`, event);
          const loadedEvents = [...byAppointment.values()];
          this.events.set(loadedEvents);
          this.appointmentsLoaded.set(true);
          loadedEvents.forEach(event => this.loadEventTags(event));
          this.dirty.set(false);
          this.dirtyEvents.clear();
        } catch {
          this.events.set([]);
          this.error.set('Die ChurchTools-Antwort konnte nicht verarbeitet werden. Bitte erneut laden oder die API-Version prüfen.');
        }
      },
      error: err => this.showError(err)
    });
  }

  eventChanged(event: EventItem): void {
    this.dirtyEvents.add(event);
    this.dirty.set(true);
    this.events.update(events => [...events]);
  }

  saveChanges(): void {
    this.saving.set(true);
    const updates = [...this.dirtyEvents].map(event => firstValueFrom(this.api.saveAppointment(event)));
    Promise.all(updates).then(() => {
      for (const event of this.dirtyEvents) event._initialTags = [...event.tags];
      this.savedRevision.update(revision => revision + 1);
      this.saving.set(false);
      this.dirty.set(false);
      this.dirtyEvents.clear();
      this.snackBar.open('Änderungen wurden gespeichert.', 'Schließen', { duration: 4000 });
    }).catch(err => {
      this.saving.set(false);
      this.showError(err);
      this.snackBar.open('Änderungen konnten nicht gespeichert werden.', 'Schließen', { duration: 6000 });
    });
  }

  onCalendarSelectionChanged(calendarIds: (number | string)[]): void {
    this.selectedCalendarIds.set(calendarIds);
    this.persistFilterSettings();
  }

  onStartDateChanged(date: string): void {
    this.startDate = date;
    this.persistFilterSettings();
  }

  onEndDateChanged(date: string): void {
    this.endDate = date;
    this.persistFilterSettings();
  }

  onFilterTextChanged(text: string): void {
    this.filterText.set(text);
    this.persistFilterSettings();
  }

  showError(error: unknown): void {
    const apiError = error as { status?: number; name?: string };
    this.error.set(apiError.status === 401
      ? 'Anmeldung fehlgeschlagen. Bitte Login-Token prüfen.'
      : apiError.status === 403
        ? 'Keine Berechtigung für diese ChurchTools-Daten oder Änderungen.'
        : apiError.name === 'TimeoutError'
          ? 'Die ChurchTools API hat innerhalb von 30 Sekunden nicht geantwortet. Bitte Verbindung und CORS-Freigabe prüfen.'
          : apiError.status === 0
            ? 'ChurchTools ist nicht erreichbar. Prüfe API-URL, Verbindung und CORS-Freigabe.'
            : `ChurchTools API Fehler (${apiError.status}). Bitte API-Berechtigungen und Installation prüfen.`);
  }

  private loadEventTags(event: EventItem): void {
    this.api.getAssignedAppointmentTags(event.id).subscribe({
      next: tags => {
        event.tags = tags;
        event._initialTags = [...tags];
        this.events.update(events => [...events]);
      },
      error: err => this.showError(err)
    });
  }

  private toDateInput(date: Date): string {
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 10);
  }

  private restoreFilterSettings(): void {
    try {
      const saved = localStorage.getItem(this.filterStorageKey);
      if (!saved) return;
      const settings = JSON.parse(saved) as { calendarIds?: unknown; startDate?: unknown; endDate?: unknown; filterText?: unknown };
      if (Array.isArray(settings.calendarIds) && settings.calendarIds.every(id => typeof id === 'string' || typeof id === 'number')) {
        this.storedCalendarIds = settings.calendarIds;
      }
      if (typeof settings.startDate === 'string' && this.isValidDateInput(settings.startDate)) this.startDate = settings.startDate;
      if (typeof settings.endDate === 'string' && this.isValidDateInput(settings.endDate)) this.endDate = settings.endDate;
      if (typeof settings.filterText === 'string') this.filterText.set(settings.filterText);
    } catch {
      // Ignore unavailable storage and malformed saved filter values.
    }
  }

  private persistFilterSettings(): void {
    try {
      localStorage.setItem(this.filterStorageKey, JSON.stringify({
        calendarIds: this.selectedCalendarIds(),
        startDate: this.startDate,
        endDate: this.endDate,
        filterText: this.filterText()
      }));
    } catch {
      // Filters remain usable if browser storage is unavailable.
    }
  }

  private isValidDateInput(value: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00`);
    return !Number.isNaN(date.getTime()) && this.toDateInput(date) === value;
  }
}
