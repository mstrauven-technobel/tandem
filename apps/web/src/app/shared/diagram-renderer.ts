import { Injectable } from '@angular/core';

/**
 * Draws a Mermaid source written by the LLM (ADR-0016). The only file that imports `mermaid`:
 * loaded on demand, the first time a diagram is shown, never in the initial bundle. Replaced by a
 * fake in the tests: drawing needs a real browser, jsdom cannot measure text.
 */
@Injectable({ providedIn: 'root' })
export class DiagramRenderer {
  private mermaid?: Promise<typeof import('mermaid').default>;
  private count = 0;

  /** The SVG of the diagram; rejects a source Mermaid cannot read. */
  async render(source: string): Promise<string> {
    const mermaid = await this.getMermaid();
    this.count += 1;
    const { svg } = await mermaid.render(`tandem-diagram-${this.count}`, source);
    return withOwnSize(svg);
  }

  private getMermaid(): Promise<typeof import('mermaid').default> {
    this.mermaid ??= import('mermaid').then(({ default: mermaid }) => {
      // strict: HTML in the labels is encoded, clicks are off; a %%{init}%% in the source cannot
      // change it. Labels as SVG text, without HTML, so that the diagram can be shown as an image.
      mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', htmlLabels: false });
      return mermaid;
    });
    return this.mermaid;
  }
}

/**
 * Mermaid sizes its SVG at `width="100%"`: shown as an image, it would stretch to the whole page.
 * The size of its `viewBox` is the size of the drawing.
 */
function withOwnSize(svg: string): string {
  const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
  const [, , width = 0, height = 0] = (root.getAttribute('viewBox') ?? '').split(/\s+/).map(Number);
  root.setAttribute('width', String(Math.ceil(width)));
  root.setAttribute('height', String(Math.ceil(height)));
  root.removeAttribute('style');
  return new XMLSerializer().serializeToString(root);
}
