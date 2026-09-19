import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import { jwtInterceptor } from './jwt.interceptor';

describe('jwtInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  const auth = { getToken: vi.fn(), logout: vi.fn() };

  beforeEach(() => {
    auth.getToken.mockReset().mockReturnValue('tok-123');
    auth.logout.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([jwtInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: auth },
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('gắn Bearer token cho request tới API của mình', () => {
    http.get(`${environment.apiUrl}schedules`).subscribe();
    const req = httpMock.expectOne(`${environment.apiUrl}schedules`);
    expect(req.request.headers.get('Authorization')).toBe('Bearer tok-123');
    req.flush([]);
  });

  it('KHÔNG gắn token cho URL ngoài API (nội dung tĩnh, CDN…)', () => {
    http.get('/content/index.json').subscribe();
    http.get('https://cdn.example.com/a.mp3').subscribe();
    const local = httpMock.expectOne('/content/index.json');
    const cdn = httpMock.expectOne('https://cdn.example.com/a.mp3');
    expect(local.request.headers.has('Authorization')).toBe(false);
    expect(cdn.request.headers.has('Authorization')).toBe(false);
    local.flush({});
    cdn.flush('');
  });

  it('401 từ API thì đăng xuất và về /login', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    http.get(`${environment.apiUrl}points`).subscribe({ error: () => undefined });
    httpMock
      .expectOne(`${environment.apiUrl}points`)
      .flush('x', { status: 401, statusText: 'Unauthorized' });
    expect(auth.logout).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/login']);
  });

  it('401 từ nơi KHÁC API không được làm người dùng bị đăng xuất', () => {
    http.get('/content/missing.json').subscribe({ error: () => undefined });
    httpMock
      .expectOne('/content/missing.json')
      .flush('x', { status: 401, statusText: 'Unauthorized' });
    expect(auth.logout).not.toHaveBeenCalled();
  });

  it('401 của chính request đăng nhập không đăng xuất (màn Login tự báo lỗi)', () => {
    http.post(`${environment.apiUrl}auth/login`, {}).subscribe({ error: () => undefined });
    httpMock
      .expectOne(`${environment.apiUrl}auth/login`)
      .flush('x', { status: 401, statusText: 'Unauthorized' });
    expect(auth.logout).not.toHaveBeenCalled();
  });
});
