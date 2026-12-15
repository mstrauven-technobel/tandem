import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { form } from '@angular/forms/signals';
import { describe, expect, it } from 'vitest';
import { integer } from './integer';

const errorsOf = (value: number) =>
  TestBed.runInInjectionContext(() => {
    const durationForm = form(signal({ durationMin: value }), (path) => integer(path.durationMin));
    return durationForm
      .durationMin()
      .errors()
      .map(({ kind }) => kind);
  });

describe('integer', () => {
  it('accepts a whole number', () => {
    expect(errorsOf(0)).toEqual([]);
    expect(errorsOf(90)).toEqual([]);
  });

  it('refuses a decimal or an empty field', () => {
    expect(errorsOf(2.5)).toEqual(['notInteger']);
    expect(errorsOf(Number.NaN)).toEqual(['notInteger']);
  });
});
