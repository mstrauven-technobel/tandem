import { Component, inject, input, resource } from '@angular/core';
import { DiagramRenderer } from './diagram-renderer';

/**
 * A diagram written by the LLM (ADR-0016), shown as an image: an SVG in an `<img>` runs no script
 * and loads nothing, and nothing is inserted with innerHTML (OWASP LLM05). A source Mermaid cannot
 * draw is shown as text, escaped by interpolation, so that the trainer can still read and fix it.
 */
@Component({
  selector: 'app-diagram',
  template: `
    @if (image.hasValue()) {
      <img class="diagram" [src]="image.value()" [alt]="alt()" />
    } @else if (image.error()) {
      <p class="muted">Diagramme illisible, source affichée :</p>
      <pre class="code"><code>{{ source() }}</code></pre>
    }
  `,
  styles: `
    .diagram {
      display: block;
      max-width: 100%;
      height: auto;
      margin: 0.5rem 0;
      padding: 0.5rem;
      border-radius: 6px;
      background: white;
    }

    .code {
      margin: 0.5rem 0 0;
      padding: 0.75rem 1rem;
      overflow-x: auto;
      border-radius: 6px;
      background: var(--mat-sys-surface-container-high);
      font-family: ui-monospace, Consolas, monospace;
    }
  `,
})
export class Diagram {
  readonly source = input.required<string>();
  /** What the diagram shows, for a screen reader. */
  readonly alt = input.required<string>();

  private readonly renderer = inject(DiagramRenderer);

  /** A data URL rather than a blob URL: nothing to free when the card changes. */
  protected readonly image = resource({
    params: () => this.source(),
    loader: async ({ params }) =>
      `data:image/svg+xml;charset=utf-8,${encodeURIComponent(await this.renderer.render(params))}`,
  });
}
