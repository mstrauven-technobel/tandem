import { describe, expect, it } from 'vitest';
import { codeSpans } from './code-spans';

describe('codeSpans', () => {
  it('cuts the code between backquotes from the text around it', () => {
    expect(codeSpans('Déclarez `prixHt` à 20.')).toEqual([
      { text: 'Déclarez ', code: false },
      { text: 'prixHt', code: true },
      { text: ' à 20.', code: false },
    ]);
  });

  it('keeps a text without backquotes whole', () => {
    expect(codeSpans('Affiche 1 à 5.')).toEqual([{ text: 'Affiche 1 à 5.', code: false }]);
  });

  it('leaves a backquote without its pair in the text', () => {
    expect(codeSpans('Un `a` et un ` seul')).toEqual([
      { text: 'Un ', code: false },
      { text: 'a', code: true },
      { text: ' et un ', code: false },
      { text: '` seul', code: false },
    ]);
  });

  it('keeps HTML as text: it is cut, never parsed', () => {
    expect(codeSpans('`<img src=x onerror=alert(1)>`')).toEqual([
      { text: '<img src=x onerror=alert(1)>', code: true },
    ]);
  });
});
