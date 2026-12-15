import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { Diagram } from './diagram';
import { DiagramRenderer } from './diagram-renderer';

/** Drawing needs a real browser: the fake answers an SVG, or refuses a source with « illisible ». */
class FakeDiagramRenderer {
  readonly sources: string[] = [];

  render(source: string): Promise<string> {
    this.sources.push(source);
    return source.includes('illisible')
      ? Promise.reject(new Error('Parse error'))
      : Promise.resolve('<svg xmlns="http://www.w3.org/2000/svg"><text>A</text></svg>');
  }
}

describe('Diagram', () => {
  let fixture: ComponentFixture<Diagram>;
  let renderer: FakeDiagramRenderer;
  let element: HTMLElement;

  beforeEach(() => {
    renderer = new FakeDiagramRenderer();
    TestBed.configureTestingModule({
      providers: [{ provide: DiagramRenderer, useValue: renderer }],
    });
    fixture = TestBed.createComponent(Diagram);
    element = fixture.nativeElement as HTMLElement;
  });

  const show = async (source: string) => {
    fixture.componentRef.setInput('source', source);
    fixture.componentRef.setInput('alt', 'Diagramme du corrigé, Niveau 2');
    await fixture.whenStable();
    fixture.detectChanges();
  };

  it('shows the drawing as an image, never inserted in the page (OWASP LLM05)', async () => {
    await show('flowchart TD\n  a --> b');

    const image = element.querySelector('img')!;
    expect(renderer.sources).toEqual(['flowchart TD\n  a --> b']);
    expect(image.getAttribute('src')).toMatch(/^data:image\/svg\+xml;charset=utf-8,%3Csvg/);
    expect(image.alt).toBe('Diagramme du corrigé, Niveau 2');
    expect(element.querySelector('svg')).toBeNull();
  });

  it('shows the source as text when Mermaid cannot draw it', async () => {
    await show('flowchart illisible <b>gras</b>');

    expect(element.querySelector('img')).toBeNull();
    expect(element.textContent).toContain('Diagramme illisible, source affichée');
    expect(element.querySelector('pre code')?.textContent).toBe('flowchart illisible <b>gras</b>');
    expect(element.querySelector('b')).toBeNull();
  });
});
