import { Component, OnInit, inject, ChangeDetectorRef, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import Swal from 'sweetalert2';
import { ProductService, AiProductItem, PriceUpdate } from '../../../../core/services/product.service';
import { CategoryService } from '../../../../core/services/category.service';
import { BrandService } from '../../../../core/services/brand.service';
import { MerchantService } from '../../../../core/services/merchant.service';
import { ICategory, ISubcategory } from '../../../../core/models/category.model';
import { IBrand } from '../../../../core/models/brand.model';
import { IMerchant } from '../../../../core/models/merchant.model';
import { API_CONFIG } from '../../../../core/config/api.config';
import { EgpCurrencyPipe } from '../../../../shared/pipes/egp-currency.pipe';

/** A catalog product found in the supplier text — prices editable before saving. */
interface ExistingRow {
  item: AiProductItem;
  image: string;
  oldWholesale: number;
  oldOriginal: number;
  oldDiscounted: number;
  wholesale: number;
  original: number;
  discountPct: number;
  selected: boolean;
  saved: boolean;
}

/** A product the supplier has but the catalog doesn't — added as a hidden draft. */
interface NewRow {
  sourceText: string;
  titleAr: string;
  title: string;
  descriptionAr: string;
  description: string;
  category: string;
  subcategory: string;
  brand: string;
  isNewBrand: boolean;
  wholesale: number;
  original: number;
  discountPct: number;
  state: 'idle' | 'saving' | 'added' | 'exists' | 'error';
  editLink: string[] | null;
}

@Component({
  selector: 'app-product-update',
  imports: [FormsModule, RouterLink, EgpCurrencyPipe],
  templateUrl: './product-update.component.html',
  styleUrl: './product-update.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProductUpdateComponent implements OnInit {
  private productService = inject(ProductService);
  private categoryService = inject(CategoryService);
  private brandService = inject(BrandService);
  private merchantService = inject(MerchantService);
  private cdr = inject(ChangeDetectorRef);

  merchants: IMerchant[] = [];
  categories: ICategory[] = [];
  brands: IBrand[] = [];

  merchant = '';
  text = '';
  isAnalyzing = false;
  isSaving = false;
  analyzed = false;

  existingRows: ExistingRow[] = [];
  newRows: NewRow[] = [];
  /** Lines the AI read but could neither match nor draft */
  unmatched: AiProductItem[] = [];

  async ngOnInit(): Promise<void> {
    const [merchants, categories, brands] = await Promise.all([
      firstValueFrom(this.merchantService.getAll()).catch(() => [] as IMerchant[]),
      firstValueFrom(this.categoryService.getDetailed()).catch(() => [] as ICategory[]),
      firstValueFrom(this.brandService.getAll()).catch(() => [] as IBrand[]),
    ]);
    this.merchants = merchants;
    this.categories = categories;
    this.brands = brands;
    this.cdr.markForCheck();
  }

  // ── Pricing (same formulas as the product form / price calculator) ──

  discounted(original: number, discountPct: number): number {
    const pct = Math.min(Math.max(+discountPct || 0, 0), 99);
    return Math.round((+original || 0) * (1 - pct / 100));
  }

  profit(original: number, discountPct: number, wholesale: number): number {
    return this.discounted(original, discountPct) - (+wholesale || 0);
  }

  profitPct(original: number, discountPct: number, wholesale: number): number {
    const w = +wholesale || 0;
    return w > 0 ? Math.round((this.profit(original, discountPct, wholesale) / w) * 100) : 0;
  }

  isChanged(row: ExistingRow): boolean {
    return row.wholesale !== row.oldWholesale
      || row.original !== row.oldOriginal
      || this.discounted(row.original, row.discountPct) !== row.oldDiscounted;
  }

  isValid(original: number, discountPct: number, wholesale: number): boolean {
    const o = +original || 0;
    const d = this.discounted(o, discountPct);
    return o > 0 && d > 0 && d <= o && (+wholesale || 0) >= 0;
  }

  get selectedCount(): number {
    return this.existingRows.filter(r => r.selected && !r.saved).length;
  }

  subcategoriesOf(slug: string): ISubcategory[] {
    return this.categories.find(c => c.slug === slug)?.subcategories || [];
  }

  onBrandChange(row: NewRow): void {
    row.isNewBrand = !!row.brand && !this.brands.some(b => b.name === row.brand);
  }

  // ── Analyze ──

  async analyze(): Promise<void> {
    const text = this.text.trim();
    if (!text || this.isAnalyzing) return;
    this.isAnalyzing = true;
    this.cdr.markForCheck();
    try {
      const { items } = await firstValueFrom(this.productService.analyzeText(text, this.merchant));
      this.buildRows(items);
      this.analyzed = true;
    } catch (err) {
      Swal.fire('تعذّر التحليل', this.errorText(err), 'error');
    } finally {
      this.isAnalyzing = false;
      this.cdr.markForCheck();
    }
  }

  private buildRows(items: AiProductItem[]): void {
    this.existingRows = [];
    this.newRows = [];
    this.unmatched = [];
    for (const item of items) {
      if (item.match.productId && item.current) {
        const c = item.current;
        const oldOriginal = c.originalPrice || 0;
        const oldDiscounted = c.discountedPrice || oldOriginal;
        const oldWholesale = c.wholesalePrice || 0;
        // Wholesale unchanged → the product is fine as it is: keep its selling price and discount.
        const wholesaleSame = item.wholesalePrice === null || item.wholesalePrice === oldWholesale;
        const row: ExistingRow = {
          item,
          image: this.imageUrl(c.image),
          oldWholesale,
          oldOriginal,
          oldDiscounted,
          wholesale: item.wholesalePrice ?? oldWholesale,
          original: wholesaleSame ? oldOriginal : (item.sellPrice ?? oldOriginal),
          // Keep the product's current discount % as the starting point; the admin edits it.
          discountPct: oldOriginal > 0 ? Math.max(0, Math.round(((oldOriginal - oldDiscounted) / oldOriginal) * 100)) : 0,
          selected: false,
          saved: false,
        };
        row.selected = !wholesaleSame
          && this.isChanged(row)
          && item.match.confidence !== 'low'
          && this.isValid(row.original, row.discountPct, row.wholesale)
          && this.profit(row.original, row.discountPct, row.wholesale) >= 0;
        this.existingRows.push(row);
      } else if (item.newProduct) {
        const np = item.newProduct;
        this.newRows.push({
          sourceText: item.sourceText,
          titleAr: np.titleAr,
          title: np.title,
          descriptionAr: np.descriptionAr,
          description: np.description,
          category: np.category || '',
          subcategory: np.subcategory || '',
          brand: np.brand,
          isNewBrand: np.isNewBrand,
          wholesale: item.wholesalePrice ?? 0,
          original: item.sellPrice ?? 0,
          discountPct: 0,
          state: 'idle',
          editLink: null,
        });
      } else {
        this.unmatched.push(item);
      }
    }
  }

  // ── Save price updates ──

  async saveUpdates(): Promise<void> {
    const rows = this.existingRows.filter(r => r.selected && !r.saved);
    if (!rows.length || this.isSaving) return;
    const bad = rows.find(r => !this.isValid(r.original, r.discountPct, r.wholesale));
    if (bad) {
      Swal.fire('أسعار غير صحيحة', `راجع أسعار «${bad.item.current?.titleAr}»: السعر لازم يكون أكبر من صفر والسعر بعد الخصم مش أكبر من السعر الأصلى.`, 'warning');
      return;
    }
    const updates: PriceUpdate[] = rows.map(r => ({
      id: r.item.match.productId!,
      variantIndex: r.item.match.variantIndex,
      wholesalePrice: +r.wholesale || 0,
      originalPrice: +r.original,
      discountedPrice: this.discounted(r.original, r.discountPct),
    }));
    this.isSaving = true;
    this.cdr.markForCheck();
    try {
      const res = await firstValueFrom(this.productService.updatePrices(updates));
      const failed = new Set(res.invalid.map(i => i.index));
      rows.forEach((r, i) => {
        if (failed.has(i)) return;
        r.saved = true;
        r.selected = false;
        r.oldWholesale = +r.wholesale || 0;
        r.oldOriginal = +r.original;
        r.oldDiscounted = this.discounted(r.original, r.discountPct);
      });
      Swal.fire({
        title: 'تم تحديث الأسعار',
        text: `اتحدّث ${res.updated} منتج${res.invalid.length ? ` — ${res.invalid.length} اترفضوا` : ''}`,
        icon: res.invalid.length ? 'warning' : 'success',
      });
    } catch (err) {
      Swal.fire('تعذّر الحفظ', this.errorText(err), 'error');
    } finally {
      this.isSaving = false;
      this.cdr.markForCheck();
    }
  }

  // ── Add new product (hidden until an image is added) ──

  async addProduct(row: NewRow): Promise<void> {
    if (row.state === 'saving' || row.state === 'added') return;
    const title = (row.title || row.titleAr).trim();
    if (!title || !row.category) {
      Swal.fire('بيانات ناقصة', 'اسم المنتج والقسم مطلوبين', 'warning');
      return;
    }
    if (!this.isValid(row.original, row.discountPct, row.wholesale)) {
      Swal.fire('أسعار غير صحيحة', 'سعر البيع لازم يكون أكبر من صفر', 'warning');
      return;
    }
    row.state = 'saving';
    this.cdr.markForCheck();
    const category = this.categories.find(c => c.slug === row.category);
    const slug = this.productService.generateSlug(title);
    const discountedPrice = this.discounted(row.original, row.discountPct);
    try {
      const res = await firstValueFrom(this.productService.createDraftProduct({
        id: `${this.productService.generateId()}${Math.random().toString(36).slice(2, 5)}`,
        title,
        titleAr: row.titleAr.trim(),
        slug,
        category: row.category,
        categoryFolder: row.category,
        categoryId: category?.id || 0,
        subcategory: row.subcategory || undefined,
        brand: row.brand.trim(),
        merchant: this.merchant || undefined,
        description: row.description.trim(),
        descriptionAr: row.descriptionAr.trim(),
        descriptionHtml: this.toHtml(row.description),
        descriptionHtmlAr: this.toHtml(row.descriptionAr),
        price: +row.original,
        wholesalePrice: +row.wholesale || 0,
        originalPrice: +row.original,
        discountedPrice,
        stock: 100,
      }));
      row.state = 'added';
      row.editLink = ['/edit', res.product.categoryFolder || row.category, res.product.slug || slug];
    } catch (err) {
      row.state = err instanceof HttpErrorResponse && err.status === 409 ? 'exists' : 'error';
      if (row.state === 'error') Swal.fire('تعذّرت الإضافة', this.errorText(err), 'error');
    } finally {
      this.cdr.markForCheck();
    }
  }

  // ── Helpers ──

  private imageUrl(src: string): string {
    if (!src) return '';
    return src.startsWith('http') ? src : `${API_CONFIG.uploadsUrl}/${src}`;
  }

  private toHtml(text: string): string {
    const escaped = (text || '').trim()
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return escaped ? escaped.split(/\n+/).map(p => `<p>${p}</p>`).join('') : '';
  }

  private errorText(err: unknown): string {
    if (err instanceof HttpErrorResponse) return err.error?.error || err.message;
    return 'حصل خطأ غير متوقع';
  }
}
