import { Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';

import { readApiError } from '../../../core/http/api-error';
import { ServeOpportunitiesService } from '../serve-opportunities.service';

@Component({
  selector: 'app-serve-cancel-dialog',
  // PrimeNG only binds Escape when the header close button is enabled.
  host: { '(document:keydown.escape)': 'dismiss()' },
  imports: [ButtonModule, DialogModule, TranslatePipe],
  templateUrl: './serve-cancel-dialog.component.html',
})
export class ServeCancelDialogComponent {
  readonly actionFailed = output<number>();
  private readonly service = inject(ServeOpportunitiesService);
  private readonly destroyRef = inject(DestroyRef);
  readonly opportunity = input.required<{ publicId: string; title: string }>();
  readonly closed = output<void>();
  readonly cancelled = output<void>();
  protected readonly deleting = signal(false);
  protected readonly deleteError = signal('');

  protected dismiss(): void {
    if (!this.deleting()) this.closed.emit();
  }

  protected cancelOpportunity(): void {
    if (this.deleting()) return;
    this.deleting.set(true);
    this.deleteError.set('');
    this.service.cancelOpportunity(this.opportunity().publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.deleting.set(false);
          this.cancelled.emit();
        },
        error: err => {
          this.deleting.set(false);
          const status = readApiError(err)?.status;
          if (status) this.actionFailed.emit(status);
          this.deleteError.set(status === 403 ? 'serve.forbidden'
            : status === 404 ? 'serve.detail.notFound'
            : status === 409 ? 'serve.dialog.failure.unavailable' : 'serve.deleteFailed');
        },
      });
  }
}
