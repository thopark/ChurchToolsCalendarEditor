import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-icon',
  standalone: true,
  imports: [CommonModule],
  template: `
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <ng-container [ngSwitch]="name">
        <ng-container *ngSwitchCase="'settings'"><path d="M10 2h4l.7 2.6a8 8 0 0 1 1.7 1l2.5-.8 2 3.5-1.9 1.8a8 8 0 0 1 0 2l1.9 1.8-2 3.5-2.5-.8a8 8 0 0 1-1.7 1L14 22h-4l-.7-2.6a8 8 0 0 1-1.7-1l-2.5.8-2-3.5L5 13.9a8 8 0 0 1 0-2l-1.9-1.8 2-3.5 2.5.8a8 8 0 0 1 1.7-1L10 2Z"/><circle cx="12" cy="12" r="3"/></ng-container>
        <ng-container *ngSwitchCase="'sync'"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9a7 7 0 0 1 11.6-2L20 12M4 12l2.8 5a7 7 0 0 0 11.6-2"/></ng-container>
        <ng-container *ngSwitchCase="'save'"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/><path d="M17 21v-8H7v8M7 3v5h8"/></ng-container>
        <ng-container *ngSwitchCase="'hourglass_top'"><path d="M6 2h12M6 22h12M7 2v5l5 5 5-5V2M7 22v-5l5-5 5 5v5"/></ng-container>
        <ng-container *ngSwitchCase="'edit'"><path d="M12 20h9"/><path d="m16.5 3.5 4 4L8 20l-5 1 1-5Z"/></ng-container>
        <ng-container *ngSwitchCase="'event_note'"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 14h2M8 17h6"/></ng-container>
        <ng-container *ngSwitchCase="'tune'"><path d="M4 21v-7m0-4V3m8 18v-9m0-4V3m8 18v-5m0-4V3M2 14h4m4-6h4m4 8h4"/></ng-container>
        <ng-container *ngSwitchCase="'lock'"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 1 1 8 0v4"/></ng-container>
        <ng-container *ngSwitchCase="'error_outline'"><circle cx="12" cy="12" r="10"/><path d="M12 8v4m0 4h.01"/></ng-container>
      </ng-container>
    </svg>
  `,
  styles: [`:host{display:inline-flex;width:1em;height:1em;flex:none;vertical-align:middle}:host svg{display:block;width:100%;height:100%}`]
})
export class AppIconComponent {
  @Input() name = '';
}
