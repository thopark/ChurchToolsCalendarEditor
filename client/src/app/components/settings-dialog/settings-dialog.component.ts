import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { AppIconComponent } from '../app-icon/app-icon.component';
import { ChurchToolsSettings } from '../../models/churchtools.models';

@Component({
  selector: 'app-settings-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule, MatButtonModule, AppIconComponent],
  templateUrl: './settings-dialog.component.html'
})
export class SettingsDialogComponent {
  @Input() baseUrl = '';
  @Input() open = false;
  @Input() hasSavedConnection = false;
  @Input() error = '';
  @Output() readonly cancel = new EventEmitter<void>();
  @Output() readonly connect = new EventEmitter<ChurchToolsSettings>();

  loginToken = '';

  submit(): void {
    this.connect.emit({ baseUrl: this.baseUrl, token: this.loginToken });
  }
}
