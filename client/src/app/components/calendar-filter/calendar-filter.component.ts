import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { AppIconComponent } from '../app-icon/app-icon.component';
import { CalendarItem } from '../../models/churchtools.models';

@Component({
  selector: 'app-calendar-filter',
  standalone: true,
  imports: [CommonModule, FormsModule, MatButtonModule, AppIconComponent],
  templateUrl: './calendar-filter.component.html'
})
export class CalendarFilterComponent {
  @Input() calendars: CalendarItem[] = [];
  @Input() selectedCalendarIds: (number | string)[] = [];
  @Input() startDate = '';
  @Input() endDate = '';
  @Input() loading = false;
  @Input() saving = false;
  @Input() dirty = false;
  @Input() resultCount = 0;
  @Input() showResultCount = false;
  @Input() filterText = '';
  @Output() readonly selectedCalendarIdsChange = new EventEmitter<(number | string)[]>();
  @Output() readonly startDateChange = new EventEmitter<string>();
  @Output() readonly endDateChange = new EventEmitter<string>();
  @Output() readonly updateRequested = new EventEmitter<void>();
  @Output() readonly saveRequested = new EventEmitter<void>();
  @Output() readonly filterTextChange = new EventEmitter<string>();

  get allCalendarsSelected(): boolean {
    return this.calendars.length > 0 && this.calendars.every(calendar => this.selectedCalendarIds.includes(calendar.id));
  }

  get someCalendarsSelected(): boolean {
    return this.selectedCalendarIds.length > 0 && !this.allCalendarsSelected;
  }

  toggleAllCalendars(checked: boolean): void {
    this.selectedCalendarIdsChange.emit(checked ? this.calendars.map(calendar => calendar.id) : []);
  }

  toggleCalendar(calendarId: number | string, checked: boolean): void {
    const updated = checked
      ? [...this.selectedCalendarIds, calendarId]
      : this.selectedCalendarIds.filter(id => id !== calendarId);
    this.selectedCalendarIdsChange.emit(updated);
  }
}
