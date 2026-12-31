import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, catchError, map, of } from 'rxjs';
import { environment } from '../../../environments/environment';

const STORAGE_KEY = 'kaf-admin-session';
const LEGACY_STORAGE_KEY = 'kaf-auth-session'; // old client-side session, no longer valid
const SESSION_REFRESH_AFTER_MS = 60 * 60 * 1000; // ask for a fresh token at most once an hour

/** What /api/auth/admin-login and /admin-refresh return. */
interface AdminSessionResponse {
  token: string;
  username: string;
  isOwner: boolean;
  persistent: boolean;
  expiresAt: string;
}

interface StoredSession extends AdminSessionResponse {
  refreshedAt: number;
}

function readStoredSession(): StoredSession | null {
  const raw = sessionStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const session = JSON.parse(raw) as StoredSession;
    if (!session?.token || !session.username) return null;
    if (new Date(session.expiresAt).getTime() <= Date.now()) return null;
    return session;
  } catch {
    return null;
  }
}

/**
 * The dashboard token for the API interceptor. A plain function (no DI) so the
 * interceptor does not depend on AuthService, which itself uses HttpClient.
 */
export function readAdminToken(): string | null {
  return readStoredSession()?.token ?? null;
}

/**
 * Dashboard sign-in. Credentials are checked by the server (ADMIN_ACCOUNTS env),
 * which returns a signed, expiring token sent as `Authorization: Bearer` on
 * every API call. Nothing secret lives in this bundle.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private router = inject(Router);
  private http = inject(HttpClient);

  private _isLoggedIn = signal<boolean>(false);
  private _currentUser = signal<string | null>(null);
  private _isOwner = signal<boolean>(false);

  readonly isLoggedIn = this._isLoggedIn.asReadonly();
  readonly currentUser = this._currentUser.asReadonly();
  readonly isAdmin = computed(() => this._isOwner());

  constructor() {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    sessionStorage.removeItem(LEGACY_STORAGE_KEY);
    const session = readStoredSession();
    if (session) {
      this.applySession(session);
      // Deferred: the refresh request runs through the interceptor, which must
      // not see this service mid-construction.
      queueMicrotask(() => this.refreshIfDue(session));
    } else {
      this.clearSession();
    }
  }

  /** Resolves true on success; false for wrong credentials. Errors carry the server message. */
  login(username: string, password: string): Observable<boolean> {
    return this.http
      .post<AdminSessionResponse>(`${environment.baseUrl}/api/auth/admin-login`, {
        username: username.trim(),
        password: password.trim(),
      })
      .pipe(
        map(res => {
          this.clearSession();
          this.storeSession(res);
          return true;
        }),
        catchError(err => {
          if (err?.status === 401) return of(false);
          throw err;
        })
      );
  }

  logout(): void {
    this.clearSession();
    this._isLoggedIn.set(false);
    this._currentUser.set(null);
    this._isOwner.set(false);
    this.router.navigate(['/login']);
  }

  checkSession(): boolean {
    const session = readStoredSession();
    if (!session) return false;
    this.refreshIfDue(session);
    return true;
  }

  getCurrentUser(): string | null {
    return this._currentUser();
  }

  // Slides the expiry forward, so an account in regular use never has to log in again.
  private refreshIfDue(session: StoredSession): void {
    if (Date.now() - session.refreshedAt < SESSION_REFRESH_AFTER_MS) return;
    // Persist the attempt first so guard checks on later navigations don't fire more refreshes.
    session.refreshedAt = Date.now();
    (session.persistent ? localStorage : sessionStorage).setItem(STORAGE_KEY, JSON.stringify(session));
    this.http.post<AdminSessionResponse>(`${environment.baseUrl}/api/auth/admin-refresh`, {}).subscribe({
      next: res => this.storeSession(res),
      error: () => { /* 401/403 are handled by the interceptor (logout); others retry next visit */ },
    });
  }

  private storeSession(res: AdminSessionResponse): void {
    const session: StoredSession = { ...res, refreshedAt: Date.now() };
    const store = res.persistent ? localStorage : sessionStorage;
    store.setItem(STORAGE_KEY, JSON.stringify(session));
    this.applySession(session);
  }

  private applySession(session: StoredSession): void {
    this._isLoggedIn.set(true);
    this._currentUser.set(session.username);
    this._isOwner.set(!!session.isOwner);
  }

  private clearSession(): void {
    sessionStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(STORAGE_KEY);
  }
}
