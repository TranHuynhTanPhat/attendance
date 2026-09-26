import { cloudinaryImage } from './cloudinary.util';

describe('cloudinaryImage', () => {
  const base = 'https://res.cloudinary.com/demo/image/upload';

  it('chèn biến đổi f_auto,q_auto,w_… sau /upload/', () => {
    expect(cloudinaryImage(`${base}/v123/hsk/a.png`, 600)).toBe(
      `${base}/f_auto,q_auto,w_600/v123/hsk/a.png`,
    );
  });

  it('giữ nguyên URL đã có biến đổi hoặc không phải Cloudinary', () => {
    const transformed = `${base}/w_200,c_fill/v1/a.png`;
    expect(cloudinaryImage(transformed, 600)).toBe(transformed);
    expect(cloudinaryImage('https://example.com/a.png', 600)).toBe('https://example.com/a.png');
    expect(cloudinaryImage('https://res.cloudinary.com/demo/raw/upload/v1/a.pptx', 600)).toBe(
      'https://res.cloudinary.com/demo/raw/upload/v1/a.pptx',
    );
  });
});
