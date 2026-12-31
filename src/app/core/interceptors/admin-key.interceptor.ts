import { HttpInterceptorFn } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { readStoredSite } from '../services/site.service';

/**
 * In production `baseUrl` is '' (same-origin via the Vercel proxy), and every URL
 * starts with '', so match the relative backend paths explicitly — otherwise the
 * admin key would also be sent to third-party hosts such as Cloudinary.
 */
function isBackendRequest(url: string): boolean {
  if (environment.baseUrl) {
    return url.startsWith(environment.baseUrl);
  }
  return url.startsWith('/api/') || url.startsWith('/uploads/');
}

/**
 * The dashboard authenticates client-side and does not hold a backend JWT, so it
 * authorizes admin-only endpoints with a shared `x-admin-key` header. Attached to
 * every backend request; harmless on endpoints that ignore it.
 *
 * Reads also get a `_ts` cache-buster: endpoints shared with the storefront answer
 * with `Cache-Control: public, max-age=1800`, so without it the browser keeps
 * serving a pre-edit copy and a saved change looks lost until that copy expires.
 *
 * `X-Site` tells the backend which storefront (kaf / perfume) the request targets,
 * so settings, banners and coupons are read and saved for the selected store.
 */
export const adminKeyInterceptor: HttpInterceptorFn = (req, next) => {
  if (isBackendRequest(req.url)) {
    // A caller may target a specific store (e.g. an invoice's own store).
    if (!req.headers.has('X-Site')) {
      req = req.clone({ setHeaders: { 'X-Site': readStoredSite() } });
    }
    if (environment.adminApiKey) {
      req = req.clone({ setHeaders: { 'x-admin-key': environment.adminApiKey } });
    }
    if (req.method === 'GET') {
      req = req.clone({ setParams: { _ts: Date.now().toString() } });
    }
  }
  return next(req);
};
