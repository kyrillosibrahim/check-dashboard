import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject, Injector } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { readStoredSite } from '../services/site.service';
import { AuthService, readAdminToken } from '../services/auth.service';

// The server's adminAuth rejection message — a 403 with any other message is not a session problem.
const ADMIN_REJECTED = 'صلاحيات الإدارة مطلوبة';

/**
 * In production `baseUrl` is '' (same-origin via the Vercel proxy), and every URL
 * starts with '', so match the relative backend paths explicitly — otherwise the
 * admin token would also be sent to third-party hosts such as Cloudinary.
 */
function isBackendRequest(url: string): boolean {
  if (environment.baseUrl) {
    return url.startsWith(environment.baseUrl);
  }
  return url.startsWith('/api/') || url.startsWith('/uploads/');
}

/**
 * Sends the dashboard session token (from /api/auth/admin-login) as
 * `Authorization: Bearer` on every backend request. When the server rejects it
 * (expired, password changed, account removed) the user is logged out.
 *
 * Reads also get a `_ts` cache-buster: endpoints shared with the storefront answer
 * with `Cache-Control: public, max-age=1800`, so without it the browser keeps
 * serving a pre-edit copy and a saved change looks lost until that copy expires.
 *
 * `X-Site` tells the backend which storefront (kaf / perfume) the request targets,
 * so settings, banners and coupons are read and saved for the selected store.
 */
export const adminKeyInterceptor: HttpInterceptorFn = (req, next) => {
  if (!isBackendRequest(req.url)) return next(req);

  // A caller may target a specific store (e.g. an invoice's own store).
  if (!req.headers.has('X-Site')) {
    req = req.clone({ setHeaders: { 'X-Site': readStoredSite() } });
  }
  const token = readAdminToken();
  if (token) {
    req = req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
  }
  if (req.method === 'GET') {
    req = req.clone({ setParams: { _ts: Date.now().toString() } });
  }

  // Resolved lazily: AuthService uses HttpClient, so injecting it up front would be circular.
  const injector = inject(Injector);
  const isLogin = req.url.includes('/api/auth/admin-login');
  return next(req).pipe(
    catchError((err: HttpErrorResponse) => {
      const rejected = err.status === 401 || (err.status === 403 && err.error?.error === ADMIN_REJECTED);
      if (token && !isLogin && rejected) {
        injector.get(AuthService).logout();
      }
      return throwError(() => err);
    })
  );
};
