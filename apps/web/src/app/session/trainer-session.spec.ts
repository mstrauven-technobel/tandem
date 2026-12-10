import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { TrainerIdentity } from '@tandem/schemas';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { credentialsInterceptor } from '../credentials.interceptor';
import { TrainerSession } from './trainer-session';

const API = 'http://localhost:3000';
const alice: TrainerIdentity = {
  trainerId: '7a2d4c1e-3b5f-4a6d-8e9c-1f2a3b4c5d6e',
  displayName: 'Alice Formatrice',
};

describe('TrainerSession', () => {
  let session: TrainerSession;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([credentialsInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    session = TestBed.inject(TrainerSession);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('restores the trainer the API knows, sending the session cookie', async () => {
    const restored = session.restore();

    const request = http.expectOne(`${API}/session`);
    expect(request.request.withCredentials).toBe(true);
    request.flush(alice);

    await expect(restored).resolves.toEqual(alice);
    expect(session.trainer()).toEqual(alice);
  });

  it('treats a 401 as "nobody signed in", and asks the API only once', async () => {
    const restored = session.restore();
    http.expectOne(`${API}/session`).flush(null, { status: 401, statusText: 'Unauthorized' });
    await expect(restored).resolves.toBeNull();

    await expect(session.restore()).resolves.toBeNull();
    http.expectNone(`${API}/session`);
  });

  it('lets any other error through: an API down is not a signed-out trainer', async () => {
    const restored = session.restore();
    http.expectOne(`${API}/session`).flush(null, { status: 500, statusText: 'Server Error' });

    await expect(restored).rejects.toMatchObject({ status: 500 });
  });

  it('opens a session with the chosen id only, then reads who is signed in', async () => {
    const opened = session.open(alice.trainerId);

    const post = http.expectOne({ method: 'POST', url: `${API}/session` });
    expect(post.request.body).toEqual({ trainerId: alice.trainerId });
    post.flush(null, { status: 204, statusText: 'No Content' });
    await Promise.resolve();
    http.expectOne({ method: 'GET', url: `${API}/session` }).flush(alice);

    await opened;
    expect(session.trainer()).toEqual(alice);
  });
});
