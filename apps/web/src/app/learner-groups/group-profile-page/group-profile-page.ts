import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { apply, form, submit } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { apiErrorMessage } from '../../shared/api-error-message';
import { ConfirmDialog, type ConfirmDialogData } from '../../shared/confirm-dialog';
import { Icon } from '../../shared/icon';
import {
  GroupProfileSections,
  sectionRules,
} from '../group-profile-sections/group-profile-sections';
import {
  emptyGroupProfileModel,
  fromLearnerGroup,
  type GroupProfileModel,
  toGroupProfileUpdate,
} from '../group-profile-model';
import { sectionProblems } from '../group-profile-summary';
import { LearnerGroupApi } from '../learner-group-api';

/**
 * The profile of a saved group, to adjust as the trainer gets to know it (ADR-0003). Saving makes
 * the next version; the training and the end of the session do not change here.
 */
@Component({
  selector: 'app-group-profile-page',
  imports: [DatePipe, GroupProfileSections, Icon, MatButtonModule, RouterLink],
  templateUrl: './group-profile-page.html',
  styleUrl: './group-profile-page.scss',
})
export class GroupProfilePage {
  private readonly api = inject(LearnerGroupApi);
  private readonly snackBar = inject(MatSnackBar);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);

  /** From the route `groups/:groupId`. */
  readonly groupId = input.required<string>();

  protected readonly group = rxResource({
    params: () => this.groupId(),
    stream: ({ params }) => this.api.get(params),
  });
  // `value()` throws while a resource is in error: read it through `hasValue()`.
  protected readonly currentGroup = computed(() =>
    this.group.hasValue() ? this.group.value() : undefined,
  );

  /** The labels of the group's competencies, from the framework of its training. */
  private readonly framework = rxResource({
    params: () => this.currentGroup()?.profile.trainingCode,
    stream: ({ params }) => this.api.competencies(params),
  });
  protected readonly labelOf = computed(
    () =>
      new Map(
        this.framework.hasValue() ? this.framework.value().map((c) => [c.code, c.label]) : [],
      ),
  );

  /** The form starts again from each saved version: the loaded one, then each one saved here. */
  protected readonly model = linkedSignal<GroupProfileModel>(() => {
    const group = this.currentGroup();
    return group ? fromLearnerGroup(group) : emptyGroupProfileModel();
  });
  protected readonly profileForm = form(this.model, (path) => apply(path, sectionRules));

  private readonly unchanged = computed(() => {
    const group = this.currentGroup();
    return (
      group !== undefined &&
      JSON.stringify(this.model()) === JSON.stringify(fromLearnerGroup(group))
    );
  });
  protected readonly canSave = computed(
    () =>
      !this.saving() &&
      !this.unchanged() &&
      Object.keys(sectionProblems(this.model())).length === 0,
  );

  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');

  /** The API answers 404 for another trainer's group as for a missing one: nothing is revealed. */
  protected readonly loadError = computed(() => {
    const error = this.group.error();
    if (!error) return '';
    return error instanceof HttpErrorResponse && error.status === 404
      ? 'Ce groupe est introuvable.'
      : apiErrorMessage(error);
  });

  protected save(): void {
    const group = this.currentGroup();
    if (!group) return;
    void submit(this.profileForm, async () => {
      const result = toGroupProfileUpdate(this.model(), group.profile.version);
      // The button is off while a section is wrong: this only narrows the type.
      if (!result.success) return;
      this.saving.set(true);
      this.errorMessage.set('');
      try {
        this.group.set(await this.api.updateProfile(group.profile.groupId, result.data));
        // The version stays internal: the trainer is told what changes for them.
        this.snackBar.open('Profil enregistré.', 'OK', { duration: 5000 });
      } catch (error) {
        this.errorMessage.set(apiErrorMessage(error));
      } finally {
        this.saving.set(false);
      }
    });
  }

  /** After a confirmation: the deletion cannot be undone. Back to the list once done. */
  protected async delete(): Promise<void> {
    const group = this.currentGroup();
    if (!group) return;
    const confirmed = await firstValueFrom(
      this.dialog
        .open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, {
          data: {
            title: 'Supprimer ce groupe ?',
            message:
              'Son profil est effacé définitivement. Les fiches et plans déjà générés restent, sans lien avec ce groupe.',
            confirm: 'Supprimer',
          },
        })
        .afterClosed(),
    );
    if (confirmed !== true) return;
    this.saving.set(true);
    this.errorMessage.set('');
    try {
      await this.api.delete(group.profile.groupId);
      this.snackBar.open('Groupe supprimé.', 'OK', { duration: 5000 });
      await this.router.navigateByUrl('/groups');
    } catch (error) {
      this.errorMessage.set(apiErrorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }
}
