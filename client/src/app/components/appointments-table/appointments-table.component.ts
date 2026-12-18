import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AppIconComponent } from '../app-icon/app-icon.component';
import { ChurchToolsApiService } from '../../services/churchtools-api.service';
import { Choice, EventItem } from '../../models/churchtools.models';

@Component({
  selector: 'app-appointments-table',
  standalone: true,
  imports: [CommonModule, FormsModule, AppIconComponent],
  templateUrl: './appointments-table.component.html'
})
export class AppointmentsTableComponent implements OnChanges {
  @Input() events: EventItem[] = [];
  @Input() tags: Choice[] = [];
  @Input() dirty = false;
  @Input() savedRevision = 0;
  @Input() filterText = '';
  @Output() readonly eventChanged = new EventEmitter<EventItem>();
  @Output() readonly apiError = new EventEmitter<unknown>();

  readonly addressSuggestions = signal<Choice[]>([]);
  readonly addressSearchEvent = signal<EventItem | null>(null);
  readonly addressSearchLoading = signal(false);
  private addressSearchTimer?: ReturnType<typeof setTimeout>;
  private readonly originalValues = new WeakMap<EventItem, Record<string, unknown>>();

  constructor(private readonly api: ChurchToolsApiService) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['savedRevision'] && !changes['savedRevision'].firstChange) {
      this.events.forEach(event => this.captureOriginalValues(event));
      return;
    }
    if (changes['events']) {
      this.events.forEach(event => {
        if (!this.originalValues.has(event)) this.captureOriginalValues(event);
      });
    }
  }

  isChanged(event: EventItem, field: 'title' | 'subtitle' | 'startTime' | 'endTime' | 'tags' | 'description' | 'address'): boolean {
    if (field === 'tags') {
      const originalTags = event._initialTags ?? (this.originalValues.get(event)?.['tags'] as (number | string)[] | undefined) ?? [];
      return this.sortedTagIds(event.tags) !== this.sortedTagIds(originalTags);
    }
    return this.originalValues.get(event)?.[field] !== event[field];
  }

  private captureOriginalValues(event: EventItem): void {
    this.originalValues.set(event, {
      title: event.title,
      subtitle: event.subtitle,
      startTime: event.startTime,
      endTime: event.endTime,
      tags: [...event.tags],
      description: event.description,
      address: event.address
    });
  }

  private sortedTagIds(tags: (number | string)[]): string {
    return tags.map(tag => String(tag)).sort().join('|');
  }

  get filteredEvents(): EventItem[] {
    const query = this.filterText.trim().toLocaleLowerCase();
    if (!query) return this.events;
    return this.events.filter(event =>
      [event.title, event.subtitle, event.description].some(value => value.toLocaleLowerCase().includes(query))
    );
  }

  navigateRows(event: KeyboardEvent): void {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    const source = event.target;
    if (!(source instanceof HTMLElement)) return;

    const cell = source.closest('td');
    const table = source.closest('table.events-table');
    if (!cell || !(table instanceof HTMLTableElement)) return;
    const body = table.tBodies.item(0);
    if (!body) return;

    const rows = Array.from(body.rows);
    const currentIndex = rows.indexOf(cell.parentElement as HTMLTableRowElement);
    if (currentIndex < 0) return;
    const nextIndex = currentIndex + (event.key === 'ArrowDown' ? 1 : -1);
    const nextRow = rows[nextIndex];
    const nextCell = nextRow?.cells.item(cell.cellIndex);
    const nextField = nextCell ? this.matchingField(nextCell, source) : null;

    event.preventDefault();
    nextField?.focus();
  }

  private matchingField(cell: HTMLTableCellElement, source: HTMLElement): HTMLElement | null {
    if (source.matches('.cell-choices input[type="checkbox"]')) {
      return cell.querySelector<HTMLElement>('.cell-choices > summary');
    }
    if (source.matches('.cell-choices > summary')) return cell.querySelector<HTMLElement>('.cell-choices > summary');
    if (source.matches('.address-option')) return cell.querySelector<HTMLElement>('.address-select');
    if (source.matches('.cell-input')) return cell.querySelector<HTMLElement>('.cell-input');
    return null;
  }

  changed(event: EventItem): void {
    this.eventChanged.emit(event);
  }

  toggleTag(event: EventItem, tagId: number | string, checked: boolean): void {
    event.tags = checked ? [...event.tags, tagId] : event.tags.filter(id => id !== tagId);
    this.changed(event);
  }

  searchAddresses(query: string, event: EventItem): void {
    this.addressSearchEvent.set(event);
    this.addressSuggestions.set([]);
    if (this.addressSearchTimer) clearTimeout(this.addressSearchTimer);
    if (query.trim().length < 2) {
      this.addressSearchLoading.set(false);
      return;
    }

    this.addressSearchLoading.set(true);
    this.addressSearchTimer = setTimeout(() => {
      this.api.searchAddresses(query).subscribe({
        next: suggestions => {
          this.addressSuggestions.set(suggestions);
          this.addressSearchLoading.set(false);
        },
        error: err => {
          this.addressSearchLoading.set(false);
          this.apiError.emit(err);
        }
      });
    }, 250);
  }

  chooseAddress(event: EventItem, address: Choice): void {
    event.address = address.value ?? address.name;
    this.changed(event);
    this.addressSearchEvent.set(null);
    this.addressSuggestions.set([]);
  }
}
