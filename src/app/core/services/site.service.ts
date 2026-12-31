import { Injectable, computed, signal } from '@angular/core';

export type SiteId = 'kaf' | 'perfume';

export const SITES: { id: SiteId; label: string }[] = [
  { id: 'kaf', label: 'كاف' },
  { id: 'perfume', label: 'كاف عطور' },
];

export const SITE_STORAGE_KEY = 'kaf-dashboard:site';

function isSiteId(value: unknown): value is SiteId {
  return SITES.some(s => s.id === value);
}

/** The storefront the dashboard is editing; unknown or missing values fall back to kaf. */
export function readStoredSite(): SiteId {
  try {
    const stored = localStorage.getItem(SITE_STORAGE_KEY);
    return isSiteId(stored) ? stored : 'kaf';
  } catch {
    return 'kaf';
  }
}

/**
 * Selected storefront. The backend scopes settings, banners and coupons by the
 * `X-Site` header (see admin-key.interceptor), so switching reloads the page to
 * make every screen refetch for the new store.
 */
@Injectable({ providedIn: 'root' })
export class SiteService {
  readonly sites = SITES;
  private readonly currentSite = signal<SiteId>(readStoredSite());
  readonly current = this.currentSite.asReadonly();
  readonly currentLabel = computed(() => this.labelFor(this.current()));

  set(id: SiteId): void {
    if (!isSiteId(id) || id === this.current()) return;
    localStorage.setItem(SITE_STORAGE_KEY, id);
    location.reload();
  }

  /** Label for an order's / record's site; records without one belong to kaf. */
  labelFor(site?: string | null): string {
    return (SITES.find(s => s.id === site) ?? SITES[0]).label;
  }
}
