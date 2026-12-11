import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';

/** What the dialog asks: the question, what follows, and the name of the action. */
export interface ConfirmDialogData {
  title: string;
  message: string;
  confirm: string;
}

/**
 * Asks before an action that cannot be undone. Closes with `true` on confirmation, nothing
 * otherwise: Escape, a click outside and « Annuler » all keep things as they are.
 */
@Component({
  selector: 'app-confirm-dialog',
  imports: [MatButtonModule, MatDialogModule],
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content>{{ data.message }}</mat-dialog-content>
    <mat-dialog-actions align="end">
      <!-- The first focus goes to « Annuler »: Enter never deletes by accident. -->
      <button mat-button mat-dialog-close cdkFocusInitial>Annuler</button>
      <button mat-flat-button class="danger" [mat-dialog-close]="true">{{ data.confirm }}</button>
    </mat-dialog-actions>
  `,
  styles: `
    .danger {
      --mat-button-filled-container-color: var(--mat-sys-error);
      --mat-button-filled-label-text-color: var(--mat-sys-on-error);
    }
  `,
})
export class ConfirmDialog {
  protected readonly data = inject<ConfirmDialogData>(MAT_DIALOG_DATA);
}
