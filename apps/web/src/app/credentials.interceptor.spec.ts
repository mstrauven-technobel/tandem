import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { API_URL } from './api-url';
import { credentialsInterceptor } from './credentials.interceptor';

describe('credentialsInterceptor', () => {
  let client: HttpClient;
  let http: HttpTestingController;
  let api: string;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([credentialsInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    client = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
    api = TestBed.inject(API_URL);
  });

  afterEach(() => http.verify());

  /** Whether the request to `url` leaves with the session cookie. */
  const sendsCookie = (url: string): boolean => {
    client.get(url).subscribe();
    const request = http.expectOne(url);
    request.flush(null);
    return request.request.withCredentials;
  };

  it('sends the session cookie to the API', () => {
    expect(sendsCookie(`${api}/session`)).toBe(true);
  });

  it('keeps it from any other origin', () => {
    expect(sendsCookie('https://example.test/session')).toBe(false);
    expect(sendsCookie('http://localhost:4200/session')).toBe(false);
  });

  it('keeps it from a host that only starts like the API', () => {
    expect(sendsCookie(`${api}.example.test/session`)).toBe(false);
  });
});
