import { parseCloudinaryUrl } from './cloudinary.service';

describe('parseCloudinaryUrl', () => {
  it('tách cloud name, key, secret', () => {
    expect(
      parseCloudinaryUrl('cloudinary://123456:abc-DEF_9@my-cloud'),
    ).toEqual({
      cloud_name: 'my-cloud',
      api_key: '123456',
      api_secret: 'abc-DEF_9',
    });
  });

  it('giải mã ký tự đặc biệt trong secret và bỏ khoảng trắng thừa', () => {
    expect(parseCloudinaryUrl(' cloudinary://1:a%2Fb@c ')?.api_secret).toBe(
      'a/b',
    );
  });

  it('thiếu phần hoặc sai giao thức → null', () => {
    expect(parseCloudinaryUrl(undefined)).toBeNull();
    expect(parseCloudinaryUrl('')).toBeNull();
    expect(parseCloudinaryUrl('cloudinary://1@c')).toBeNull();
    expect(parseCloudinaryUrl('https://1:2@c')).toBeNull();
    expect(parseCloudinaryUrl('không phải url')).toBeNull();
  });
});
