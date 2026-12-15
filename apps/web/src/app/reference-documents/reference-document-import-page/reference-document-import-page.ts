import { Component, computed, inject, signal } from '@angular/core';
import { form, FormField, maxLength, required, submit, validate } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';
import type { Confidentiality, ReferenceDocumentImportResult, TrainingCode } from '@tandem/schemas';
import { apiErrorMessage } from '../../shared/api-error-message';
import { Icon } from '../../shared/icon';
import { TrainingSelect } from '../../shared/training-select';
import { pageList } from '../page-list';
import { ReferenceDocumentApi } from '../reference-document-api';

/** The fields of the form; the file is kept apart, as a signal form holds plain values. */
interface ImportModel {
  title: string;
  trainingCode: TrainingCode | '';
  confidentiality: Confidentiality | '';
  containsNoPersonalData: boolean;
}

/** As the API: the title is cut at 200 characters, after its spaces are trimmed. */
const TITLE_MAX_LENGTH = 200;

const emptyImport = (): ImportModel => ({
  title: '',
  trainingCode: '',
  confidentiality: '',
  containsNoPersonalData: false,
});

/**
 * Import of one PDF (ADR-0005): the trainer is reminded of the licence and attests the file holds
 * no personal data before sending it. The answer tells which pages hold a suspicious phrase and
 * which have no text the extraction can read.
 */
@Component({
  selector: 'app-reference-document-import-page',
  imports: [
    FormField,
    Icon,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressBarModule,
    RouterLink,
    TrainingSelect,
  ],
  templateUrl: './reference-document-import-page.html',
  styleUrl: './reference-document-import-page.scss',
})
export class ReferenceDocumentImportPage {
  private readonly api = inject(ReferenceDocumentApi);

  protected readonly titleMaxLength = TITLE_MAX_LENGTH;
  protected readonly confidentialities: readonly { value: Confidentiality; label: string }[] = [
    { value: 'PUBLIC', label: 'Public' },
    { value: 'INTERNAL', label: 'Interne' },
    { value: 'CONFIDENTIAL', label: 'Confidentiel' },
  ];
  protected readonly pageList = pageList;

  protected readonly model = signal<ImportModel>(emptyImport());
  protected readonly importForm = form(this.model, (path) => {
    required(path.trainingCode);
    required(path.confidentiality);
    // Counted without the spaces around, as the API trims the title before checking it.
    validate(path.title, ({ value }) => (value().trim() === '' ? { kind: 'required' } : undefined));
    maxLength(path.title, TITLE_MAX_LENGTH);
    validate(path.containsNoPersonalData, ({ value }) =>
      value() ? undefined : { kind: 'notAttested' },
    );
  });
  protected readonly file = signal<File | undefined>(undefined);
  protected readonly ready = computed(() => this.importForm().valid() && this.file() !== undefined);

  protected readonly importing = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly result = signal<ReferenceDocumentImportResult | undefined>(undefined);

  protected chooseFile(event: Event): void {
    this.file.set((event.target as HTMLInputElement).files?.[0]);
  }

  protected send(): void {
    void submit(this.importForm, async () => {
      const file = this.file();
      const { title, trainingCode, confidentiality } = this.model();
      // The button is disabled until then: this only narrows the types.
      if (!file || trainingCode === '' || confidentiality === '') return;
      this.importing.set(true);
      this.errorMessage.set('');
      try {
        this.result.set(
          await this.api.import({ file, title: title.trim(), trainingCode, confidentiality }),
        );
      } catch (error) {
        this.errorMessage.set(apiErrorMessage(error));
      } finally {
        this.importing.set(false);
      }
    });
  }

  /** Back to an empty form, for another PDF. */
  protected another(): void {
    this.model.set(emptyImport());
    this.file.set(undefined);
    this.result.set(undefined);
  }
}
