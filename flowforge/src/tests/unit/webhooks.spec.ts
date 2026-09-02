import { verifyHmacSignature } from '../../api/routes/webhooks';
import crypto from 'crypto';

describe('verifyHmacSignature', () => {
  it('should return true for a valid signature', () => {
    const secret = 'my-secret';
    const body = 'my-body';
    const signature = 'sha256=' + crypto.createHmac('sha256', secret).update(body).digest('hex');
    expect(verifyHmacSignature(secret, body, signature)).toBe(true);
  });

  it('should return false for an invalid signature', () => {
    const secret = 'my-secret';
    const body = 'my-body';
    const signature = 'sha256=invalid';
    expect(verifyHmacSignature(secret, body, signature)).toBe(false);
  });

  it('should return false when timingSafeEqual throws due to length mismatch', () => {
    const secret = 'my-secret';
    const body = 'my-body';
    const signature = 'sha256=short';
    expect(verifyHmacSignature(secret, body, signature)).toBe(false);
  });

  it('should return false for malformed data causing an error', () => {
    const secret = 'my-secret';
    // Passing a malformed signature that throws an error in Buffer.from or timingSafeEqual
    expect(verifyHmacSignature(secret, 'body', null as any)).toBe(false);
  });
});
