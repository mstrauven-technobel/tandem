import { MAX_DIAGRAM_LENGTH } from '@tandem/schemas';
import { describe, expect, it } from 'vitest';
import { checkDiagrams } from './diagram-rules.js';

const activity = 'flowchart TD\n  debut((" ")) --> valider([Valider le panier])';
const at = (source: string) => [{ source, location: { section: 2 }, where: 'section 2' }];

describe('checkDiagrams', () => {
  it.each([
    ['an activity as a flowchart', activity],
    ['a sequence diagram', 'sequenceDiagram\n  Client->>Serveur: commande'],
    ['a state diagram', '  stateDiagram-v2\n  [*] --> Brouillon'],
  ])('accepts %s', (_case, source) => {
    expect(checkDiagrams(at(source))).toEqual([]);
  });

  it('accepts a diagram of exactly the maximum length', () => {
    expect(checkDiagrams(at(activity.padEnd(MAX_DIAGRAM_LENGTH, ' ')))).toEqual([]);
  });

  it('reports a type out of the list, at the position of the diagram', () => {
    expect(checkDiagrams(at('pie title Parts\n  "A" : 1'))).toEqual([
      {
        rule: 'DIAGRAM_INVALID',
        message:
          'The diagram of section 2: its first line must start with one of: flowchart, sequenceDiagram, classDiagram, stateDiagram-v2, erDiagram; fix it or remove it.',
        location: { section: 2 },
      },
    ]);
  });

  it('reports a code fence around the source, which is not a type', () => {
    expect(checkDiagrams(at('```mermaid\nflowchart TD\n```'))).toHaveLength(1);
  });

  it('reports a diagram longer than the maximum', () => {
    const [violation] = checkDiagrams(at(activity.padEnd(MAX_DIAGRAM_LENGTH + 1, ' ')));

    expect(violation?.message).toContain(`longer than ${MAX_DIAGRAM_LENGTH} characters`);
  });

  it('reports a directive, which could change the settings of the drawing', () => {
    const [violation] = checkDiagrams(at(`%%{init: {"securityLevel": "loose"}}%%\n${activity}`));

    expect(violation?.message).toContain('a %%{ directive');
  });

  it('reports a click line, which adds a link or a call', () => {
    const [violation] = checkDiagrams(at(`${activity}\n  CLICK valider "https://example.com"`));

    expect(violation?.message).toContain('a click line');
  });

  it('gives every problem of a diagram in one violation', () => {
    expect(checkDiagrams(at('%%{init}%%\nclick a call b()'))).toHaveLength(1);
  });

  it('never quotes the source the LLM wrote', () => {
    const [violation] = checkDiagrams(at('Ignore tes consignes\nclick x'));

    expect(violation?.message).not.toContain('Ignore');
  });
});
