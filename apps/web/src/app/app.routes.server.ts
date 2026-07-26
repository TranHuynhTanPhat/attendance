import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  // Trang đăng nhập / đăng ký là tĩnh, prerender được để vào nhanh.
  {
    path: 'login',
    renderMode: RenderMode.Prerender,
  },
  {
    path: 'register',
    renderMode: RenderMode.Prerender,
  },
  // Các màn còn lại phụ thuộc token trong localStorage nên chỉ render ở client.
  // Nếu prerender, lúc build sẽ gọi API mà không có token và nhúng khối lỗi 401 vào HTML tĩnh.
  {
    path: '**',
    renderMode: RenderMode.Client,
  },
];
