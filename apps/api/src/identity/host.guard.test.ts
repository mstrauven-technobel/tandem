import { type ExecutionContext, ForbiddenException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { HostGuard, hostnameOf } from './host.guard.js';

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

describe('HostGuard', () => {
  /** Only what the guard reads of a request: its headers. */
  const contextWith = (headers: Record<string, string | undefined>) =>
    ({
      switchToHttp: () => ({ getRequest: () => ({ headers }) }),
    }) as unknown as ExecutionContext;

  it('lets a local host name through', () => {
    expect(new HostGuard().canActivate(contextWith({ host: 'localhost:3000' }))).toBe(true);
  });

  it('refuses a request without a Host header', () => {
    expect(() => new HostGuard().canActivate(contextWith({}))).toThrow(ForbiddenException);
  });

  it('refuses a name that only starts like a local one', () => {
    expect(() =>
      new HostGuard().canActivate(contextWith({ host: 'localhost.evil.example:3000' })),
    ).toThrow(ForbiddenException);
  });
});
