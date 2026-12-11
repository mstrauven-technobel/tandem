import { Injectable, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { type RouterStateSnapshot, TitleStrategy } from '@angular/router';

/**
 * The name of each page, written once in the `title` of its route: shown in the toolbar, and in the
 * browser tab after "Tandem · ". Replaces Angular's default strategy (app.config).
 */
@Injectable({ providedIn: 'root' })
export class PageTitle extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly current = signal('');
  /** The name of the page shown, '' for a route without a title. */
  readonly heading = this.current.asReadonly();

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const heading = this.buildTitle(snapshot) ?? '';
    this.current.set(heading);
    this.title.setTitle(heading === '' ? 'Tandem' : `Tandem · ${heading}`);
  }
}
