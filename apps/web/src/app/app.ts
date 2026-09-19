import { Component, inject, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ConfirmHost } from './shared/ui/confirm-dialog/confirm-host';
import { ConfirmService } from './shared/ui/confirm-dialog/confirm.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ConfirmHost],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly title = signal('attendance-web');
  protected readonly confirm = inject(ConfirmService);
}
