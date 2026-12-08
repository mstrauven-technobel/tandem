import { describe, expect, it } from 'vitest';
import { hostnameOf } from './host.guard.js';

describe('hostnameOf', () => {
  it('drops the port of a host name', () => {
    expect(hostnameOf('localhost:3000')).toBe('localhost');
  });

  it('keeps the brackets of an IPv6 address and drops its port', () => {
    expect(hostnameOf('[::1]:3000')).toBe('[::1]');
  });

  it('compares names in lower case, as DNS does', () => {
    expect(hostnameOf('LocalHost:3000')).toBe('localhost');
  });
});
