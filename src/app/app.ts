import { Component, inject, ChangeDetectionStrategy, computed, signal } from '@angular/core';
import { RouterOutlet, RouterLink, RouterLinkActive, Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';
import { ThemeService } from './core/services/theme.service';
import { AuthService } from './core/services/auth.service';
import { GuardianAngelService } from './core/services/guardian-angel.service';
import { ActivityTrackerService } from './core/services/activity-tracker.service';
import { KeepAliveService } from './core/services/keep-alive.service';
import { BadgeService } from './core/services/badge.service';
import { SidebarStateService } from './core/services/sidebar-state.service';
import { PinnedShortcutsService, PinnedItem } from './core/services/pinned-shortcuts.service';
import { SiteService, SiteId } from './core/services/site.service';
import Swal from 'sweetalert2';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class App {
  themeService = inject(ThemeService);
  authService = inject(AuthService);
  guardianAngel = inject(GuardianAngelService);
  badges = inject(BadgeService);
  sidebarState = inject(SidebarStateService);
  pinned = inject(PinnedShortcutsService);
  siteService = inject(SiteService);
  private activityTracker = inject(ActivityTrackerService);
  private keepAlive = inject(KeepAliveService);
  private router = inject(Router);
  private readonly CUSTOMER_GROUP_PATHS = ['/customer-visits', '/customer-activity', '/customer-funnel'];
  private currentUrl = signal('/');
  sidebarOpen = false;
  customerGroupOpen = signal(false);

  /** routerLinkActive only binds to anchors, so the group's <button> header
   *  derives its highlight from the current URL instead. */
  customerGroupActive = computed(() =>
    this.CUSTOMER_GROUP_PATHS.some(p => this.currentUrl().startsWith(p)));

  constructor() {
    this.activityTracker.start();
    this.keepAlive.start();

    // Sidebar badges: refresh on load, on every navigation, and every 60s.
    this.badges.refresh();
    this.router.events
      .pipe(filter(e => e instanceof NavigationEnd))
      .subscribe(e => {
        this.badges.refresh();
        const url = (e as NavigationEnd).urlAfterRedirects;
        this.currentUrl.set(url);
        // Deep link / hard refresh onto a child route: reveal it automatically.
        if (this.CUSTOMER_GROUP_PATHS.some(p => url.startsWith(p))) this.customerGroupOpen.set(true);
      });
    setInterval(() => this.badges.refresh(), 60_000);
  }

  toggleTheme(): void {
    this.themeService.toggleTheme();
  }

  toggleSidebar(): void {
    this.sidebarOpen = !this.sidebarOpen;
  }

  closeSidebar(): void {
    this.sidebarOpen = false;
  }

  toggleCustomerGroup(): void {
    this.customerGroupOpen.update(v => !v);
  }

  togglePin(event: Event, item: PinnedItem): void {
    event.preventDefault();
    event.stopPropagation();
    this.pinned.toggle(item);
  }

  async switchSite(id: SiteId): Promise<void> {
    if (id === this.siteService.current()) return;
    const result = await Swal.fire({
      title: `التبديل إلى «${this.siteService.labelFor(id)}»؟`,
      text: 'سيتم إعادة تحميل الصفحة لعرض بيانات المتجر المختار.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'تبديل',
      cancelButtonText: 'إلغاء',
    });
    if (result.isConfirmed) this.siteService.set(id);
  }

  logout(): void {
    this.sidebarOpen = false;
    this.authService.logout();
  }
}
