import { Component, inject, OnInit, ChangeDetectorRef, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BannerService } from '../../../../core/services/banner.service';
import { ImageCompressionService } from '../../../../core/services/image-compression.service';
import { IBanner } from '../../../../core/models/banner.model';
import { API_CONFIG } from '../../../../core/config/api.config';
import { BackupService } from '../../../../core/services/backup.service';
import { SiteService } from '../../../../core/services/site.service';
import { PasteImageDirective } from '../../../../core/directives/paste-image.directive';
import Swal from 'sweetalert2';

@Component({
  selector: 'app-banner-manage',
  imports: [FormsModule, PasteImageDirective],
  templateUrl: './banner-manage.component.html',
  styleUrl: './banner-manage.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BannerManageComponent implements OnInit {
  private bannerService = inject(BannerService);
  private compressionService = inject(ImageCompressionService);
  private cdr = inject(ChangeDetectorRef);
  private backupService = inject(BackupService);
  siteService = inject(SiteService);

  banners: IBanner[] = [];
  bannerLink = '';
  bannerPage: 'home' | 'offers' | 'home-below' | 'below-categories' | 'below-bestselling' | 'below-brands' = 'home';
  selectedFile: File | null = null;
  imagePreview: string | null = null;
  compressionInfo = '';
  isLoading = true;
  isSaving = false;
  error = '';
  /** Banner being edited in the top form (null = add mode) */
  editingBanner: IBanner | null = null;
  dragIndex = -1;
  dragOverIndex = -1;

  ngOnInit(): void {
    this.loadBanners();
  }

  loadBanners(): void {
    this.isLoading = true;
    this.error = '';
    this.bannerService.getAll().subscribe({
      next: (banners) => {
        this.banners = banners;
        this.isLoading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.error = 'فشل تحميل البنرات. تأكد أن السيرفر شغال.';
        this.isLoading = false;
        this.cdr.markForCheck();
      }
    });
  }

  async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) await this.processBannerFile(input.files[0]);
  }

  async onPastedImage(file: File): Promise<void> {
    await this.processBannerFile(file);
  }

  private async processBannerFile(file: File): Promise<void> {
    try {
      const animated = file.type === 'image/gif' || await this.isAnimatedWebp(file);
      if (animated) {
        this.imagePreview = URL.createObjectURL(file);
        this.compressionInfo = `${Math.round(file.size / 1024)} KB (متحرك - بدون ضغط)`;
        this.selectedFile = file;
        this.cdr.markForCheck();
        return;
      }
      // Banners are full-width hero images — keep them crisp: up to 1920px wide
      // and high quality (≤500KB) instead of the aggressive 1200px/80KB default.
      const result = await this.compressionService.compressImage(file, 1920, 1080, 500, 0.9);
      this.imagePreview = result.dataUrl;
      this.compressionInfo = `${result.originalKB} KB → ${result.compressedKB} KB`;
      const blob = this.dataUrlToBlob(result.dataUrl);
      this.selectedFile = new File([blob], 'banner.webp', { type: 'image/webp' });
      this.cdr.markForCheck();
    } catch {
      Swal.fire('خطأ', 'فشل معالجة الصورة', 'error');
    }
  }

  private async isAnimatedWebp(file: File): Promise<boolean> {
    if (file.type !== 'image/webp') return false;
    const buffer = await file.slice(0, 100).arrayBuffer();
    const text = String.fromCharCode(...new Uint8Array(buffer));
    return text.includes('ANIM');
  }

  onEdit(banner: IBanner): void {
    this.editingBanner = banner;
    this.bannerLink = banner.link || '';
    this.bannerPage = banner.page;
    this.selectedFile = null;
    this.imagePreview = this.getImageUrl(banner);
    this.compressionInfo = '';
    this.cdr.markForCheck();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  cancelEdit(): void {
    this.resetForm();
  }

  onSave(): void {
    if (this.editingBanner) {
      this.saveEdit(this.editingBanner);
      return;
    }
    if (!this.selectedFile) return;

    this.isSaving = true;
    const fd = new FormData();
    fd.append('image', this.selectedFile);
    fd.append('link', this.bannerLink.trim());
    fd.append('page', this.bannerPage);

    this.bannerService.create(fd).subscribe({
      next: () => {
        Swal.fire({ title: 'تم إضافة البنر!', icon: 'success', timer: 1500, showConfirmButton: false });
        this.resetForm();
        this.loadBanners();
      },
      error: (err) => {
        Swal.fire('خطأ', err?.error?.error || 'فشل الإضافة', 'error');
        this.isSaving = false;
        this.cdr.markForCheck();
      }
    });
  }

  private saveEdit(banner: IBanner): void {
    this.isSaving = true;
    const fd = new FormData();
    if (this.selectedFile) fd.append('image', this.selectedFile);
    fd.append('link', this.bannerLink.trim());
    fd.append('page', this.bannerPage);

    this.bannerService.update(banner.id, fd).subscribe({
      next: () => {
        Swal.fire({ title: 'تم تعديل البنر!', icon: 'success', timer: 1500, showConfirmButton: false });
        this.resetForm();
        this.loadBanners();
      },
      error: (err) => {
        Swal.fire('خطأ', err?.error?.error || 'فشل التعديل', 'error');
        this.isSaving = false;
        this.cdr.markForCheck();
      }
    });
  }

  // ─── Drag & drop reorder ───

  onDragStart(event: DragEvent, index: number): void {
    this.dragIndex = index;
    event.dataTransfer?.setData('text/plain', String(index));
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  onDragOver(event: DragEvent, index: number): void {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    if (this.dragOverIndex !== index) {
      this.dragOverIndex = index;
      this.cdr.markForCheck();
    }
  }

  onDragLeave(index: number): void {
    if (this.dragOverIndex === index) {
      this.dragOverIndex = -1;
      this.cdr.markForCheck();
    }
  }

  onDrop(event: DragEvent, targetIndex: number): void {
    event.preventDefault();
    const from = this.dragIndex;
    this.dragIndex = -1;
    this.dragOverIndex = -1;
    if (from === -1 || from === targetIndex) { this.cdr.markForCheck(); return; }
    this.moveBanner(from, targetIndex);
  }

  onDragEnd(): void {
    this.dragIndex = -1;
    this.dragOverIndex = -1;
    this.cdr.markForCheck();
  }

  /** Arrow buttons: same reorder without dragging */
  moveBy(index: number, delta: number): void {
    const target = index + delta;
    if (target < 0 || target >= this.banners.length) return;
    this.moveBanner(index, target);
  }

  private moveBanner(from: number, to: number): void {
    const list = [...this.banners];
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved);
    this.banners = list;
    this.cdr.markForCheck();
    this.bannerService.reorder(list.map(b => b.id)).subscribe({
      error: () => {
        Swal.fire('خطأ', 'فشل حفظ الترتيب', 'error');
        this.loadBanners();
      }
    });
  }

  async onDelete(banner: IBanner): Promise<void> {
    const result = await Swal.fire({
      title: 'هل أنت متأكد؟',
      text: 'حذف هذا البنر',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc3545',
      confirmButtonText: 'نعم، احذفه!',
      cancelButtonText: 'إلغاء',
    });
    if (result.isConfirmed) {
      this.bannerService.delete(banner.id).subscribe({
        next: () => {
          Swal.fire('تم حذف البنر!', '', 'success');
          this.loadBanners();
        },
        error: (err) => {
          Swal.fire('خطأ', err?.error?.error || 'فشل الحذف', 'error');
        }
      });
    }
  }

  getImageUrl(banner: IBanner): string {
    return banner.image ? (banner.image.startsWith('http') ? banner.image : `${API_CONFIG.uploadsUrl}/${banner.image}`) : '';
  }

  getPageLabel(page: string): string {
    if (page === 'offers') return 'صفحة العروض';
    if (page === 'home-below') return 'أسفل السلايدر';
    if (page === 'below-bestselling') return 'تحت المنتجات الأكثر مبيعاً';
    if (page === 'below-categories') return 'تحت تسوق حسب الأقسام';
    if (page === 'below-brands') return 'تحت العلامات التجارية';
    return 'الصفحة الرئيسية';
  }

  private resetForm(): void {
    this.editingBanner = null;
    this.selectedFile = null;
    this.imagePreview = null;
    this.bannerLink = '';
    this.bannerPage = 'home';
    this.compressionInfo = '';
    this.isSaving = false;
    this.cdr.markForCheck();
  }

  private dataUrlToBlob(dataUrl: string): Blob {
    const parts = dataUrl.split(',');
    const mime = parts[0].match(/:(.*?);/)?.[1] || 'image/webp';
    const binary = atob(parts[1]);
    const array = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      array[i] = binary.charCodeAt(i);
    }
    return new Blob([array], { type: mime });
  }

  // ─── Backup / Restore ───

  async downloadBackup(): Promise<void> {
    if (!this.banners.length) {
      Swal.fire('تنبيه', 'لا توجد بنرات لتحميلها', 'warning');
      return;
    }

    Swal.fire({ title: 'جاري تجهيز النسخة الاحتياطية...', html: '0 / ' + this.banners.length, allowOutsideClick: false, didOpen: () => Swal.showLoading() });

    const bannersWithImages = [];
    let imgOk = 0;
    let imgTotal = 0;
    for (let i = 0; i < this.banners.length; i++) {
      const banner = this.banners[i];
      const imageUrl = this.getImageUrl(banner);
      let imageBase64 = '';
      if (imageUrl) {
        imgTotal++;
        imageBase64 = await this.backupService.imageToBase64(imageUrl);
        if (imageBase64) imgOk++;
      }
      bannersWithImages.push({ ...banner, imageBase64 });
      Swal.update({ html: `${i + 1} / ${this.banners.length}` });
    }

    this.backupService.downloadJson(bannersWithImages, 'banners_backup');

    if (imgTotal > 0 && imgOk < imgTotal) {
      Swal.fire({ title: 'تم التحميل', html: `تم حفظ <b>${imgOk}</b> صورة من <b>${imgTotal}</b><br>بعض الصور لم يتم تحميلها`, icon: 'warning' });
    } else {
      Swal.fire({ title: 'تم تحميل النسخة الاحتياطية!', html: `تم حفظ <b>${imgOk}</b> صورة من <b>${imgTotal}</b>`, icon: 'success', timer: 2000, showConfirmButton: false });
    }
  }

  async restoreBackup(): Promise<void> {
    try {
      const data = await this.backupService.restoreJson<(IBanner & { imageBase64?: string })[]>();
      if (!Array.isArray(data)) {
        Swal.fire('خطأ', 'الملف لا يحتوى على بيانات بنرات صحيحة', 'error');
        return;
      }
      const confirm = await Swal.fire({
        title: 'استرجاع البيانات',
        html: `سيتم رفع <b>${data.length}</b> بنر من الملف.<br>هل تريد المتابعة؟`,
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: 'نعم، استرجع',
        cancelButtonText: 'إلغاء',
      });
      if (!confirm.isConfirmed) return;

      Swal.fire({ title: 'جاري الاسترجاع...', html: '0 / ' + data.length, allowOutsideClick: false, didOpen: () => Swal.showLoading() });

      let success = 0;
      let failed = 0;
      let imagesRestored = 0;
      for (let i = 0; i < data.length; i++) {
        const banner = data[i];
        try {
          const fd = new FormData();
          fd.append('link', banner.link || '');
          fd.append('page', banner.page || 'home');

          let hasImage = false;
          if (banner.imageBase64) {
            const file = this.backupService.base64ToFile(banner.imageBase64, `banner-${Date.now()}`);
            if (file) { fd.append('image', file); hasImage = true; }
          }

          await new Promise<void>((resolve) => {
            // Try update first (image optional), fallback to create (image required)
            this.bannerService.update(banner.id, fd).subscribe({
              next: () => { success++; if (hasImage) imagesRestored++; resolve(); },
              error: () => {
                if (!hasImage) { failed++; resolve(); return; }
                // Create requires image - only try if we have one
                const createFd = new FormData();
                createFd.append('link', banner.link || '');
                createFd.append('page', banner.page || 'home');
                if (banner.imageBase64) {
                  const file = this.backupService.base64ToFile(banner.imageBase64, `banner-${Date.now()}`);
                  if (file) createFd.append('image', file);
                }
                this.bannerService.create(createFd).subscribe({
                  next: () => { success++; imagesRestored++; resolve(); },
                  error: () => { failed++; resolve(); }
                });
              }
            });
          });
        } catch {
          failed++;
        }
        Swal.update({ html: `${i + 1} / ${data.length}` });
      }
      await Swal.fire('تم الاسترجاع', `نجح: ${success} | فشل: ${failed}<br>صور: ${imagesRestored} / ${data.length}`, success > 0 ? 'success' : 'error');
      this.loadBanners();
    } catch (err) {
      if (err) Swal.fire('خطأ', String(err), 'error');
    }
  }
}
