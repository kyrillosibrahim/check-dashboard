import { ChangeDetectionStrategy, ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import Swal from 'sweetalert2';
import { NotificationService, SendNotificationPayload } from '../../../../core/services/notification.service';
import { SiteService } from '../../../../core/services/site.service';

type Audience = 'all' | 'orderStatus' | 'none';

@Component({
  selector: 'app-customer-notifications',
  imports: [FormsModule, RouterLink],
  templateUrl: './customer-notifications.component.html',
  styleUrl: './customer-notifications.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CustomerNotificationsComponent {
  private notificationService = inject(NotificationService);
  private cdr = inject(ChangeDetectorRef);
  siteService = inject(SiteService);

  /** Fixed per route: /customer-notifications sends messages, /discount-codes sends coupons. */
  readonly type: 'general' | 'coupon' = inject(ActivatedRoute).snapshot.data['type'] === 'coupon' ? 'coupon' : 'general';
  title = '';
  body = '';
  link = '';
  couponCode = '';
  couponPercentage: number | null = null;
  /** Coupon validity chosen by the admin (sent to the server in hours). */
  durationValue: number | null = 24;
  durationUnit: 'hours' | 'days' = 'hours';

  audience: Audience = 'all';
  orderStatus = 'shipped';

  isSending = false;

  readonly statuses = [
    { value: 'pending', label: 'قيد الانتظار' },
    { value: 'processing', label: 'جاري التجهيز' },
    { value: 'shipped', label: 'تم الشحن' },
    { value: 'delivered', label: 'تم التوصيل' },
  ];

  get durationHours(): number {
    return Number(this.durationValue) * (this.durationUnit === 'days' ? 24 : 1);
  }

  get durationLabel(): string {
    return `${this.durationValue ?? ''} ${this.durationUnit === 'days' ? 'يوم' : 'ساعة'}`;
  }

  /** A coupon created for sharing outside the site — no notification is sent. */
  get isPublicCode(): boolean {
    return this.type === 'coupon' && this.audience === 'none';
  }

  send(): void {
    if (!this.isPublicCode && !this.body.trim() && !this.title.trim()) {
      Swal.fire('تنبيه', 'اكتب نص الرسالة أولاً', 'warning');
      return;
    }
    if (this.type === 'coupon' && (!this.couponCode.trim() || !this.couponPercentage)) {
      Swal.fire('تنبيه', 'كود الخصم ونسبته مطلوبان', 'warning');
      return;
    }
    if (this.type === 'coupon' && (!Number.isInteger(Number(this.durationValue)) || Number(this.durationValue) < 1 || this.durationHours > 8760)) {
      Swal.fire('تنبيه', 'مدة الصلاحية يجب أن تكون بين ساعة و 365 يوم', 'warning');
      return;
    }

    const target: SendNotificationPayload['target'] =
      this.audience === 'none' ? 'none'
        : this.audience === 'orderStatus' ? { orderStatus: this.orderStatus } : 'all';

    const payload: SendNotificationPayload = {
      type: this.type,
      title: this.title.trim(),
      body: this.body.trim(),
      link: this.link.trim() || undefined,
      target,
    };
    if (this.type === 'coupon') {
      payload.coupon = {
        code: this.couponCode.trim().toUpperCase(),
        discountPercentage: Number(this.couponPercentage),
        durationHours: this.durationHours,
      };
    }

    // Captured before resetForm() clears the fields.
    const isPublicCode = this.isPublicCode;
    const publicCodeText = `الكود ${payload.coupon?.code} شغّال لمدة ${this.durationLabel} لأى حد معاه`;

    this.isSending = true;
    this.notificationService.send(payload).subscribe({
      next: res => {
        if (isPublicCode) {
          Swal.fire({ icon: 'success', title: 'تم إنشاء الكود', text: publicCodeText });
        } else {
          Swal.fire({
            icon: 'success',
            title: 'تم الإرسال',
            text: `وصلت الرسالة إلى ${res.sent} عميل (${res.audience})`,
            timer: 2500,
            showConfirmButton: false,
          });
        }
        this.resetForm();
        this.isSending = false;
        this.cdr.markForCheck();
      },
      error: err => {
        Swal.fire('خطأ', err?.error?.error || 'فشل إرسال الإشعار', 'error');
        this.isSending = false;
        this.cdr.markForCheck();
      },
    });
  }

  private resetForm(): void {
    this.title = '';
    this.body = '';
    this.link = '';
    this.couponCode = '';
    this.couponPercentage = null;
    this.durationValue = 24;
    this.durationUnit = 'hours';
  }
}
