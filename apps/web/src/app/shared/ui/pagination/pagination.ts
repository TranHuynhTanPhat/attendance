import { Component, input, output } from '@angular/core';
import { LucideChevronLeft, LucideChevronRight } from '@lucide/angular';

/** Điều hướng trang, dùng chung cho các màn danh sách gọi API có phân trang. */
@Component({
  selector: 'app-pagination',
  imports: [LucideChevronLeft, LucideChevronRight],
  templateUrl: './pagination.html',
})
export class Pagination {
  readonly page = input(1);
  readonly totalPages = input(1);
  readonly pageChange = output<number>();

  goTo(page: number): void {
    if (page < 1 || page > this.totalPages() || page === this.page()) return;
    this.pageChange.emit(page);
  }
}
