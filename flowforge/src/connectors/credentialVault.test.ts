import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encryptCredential, decryptCredential } from './credentialVault';

test('credentialVault tests', async (t) => {
  await t.test('encrypt and decrypt cycle (happy path)', () => {
    const data = { secret: 'my-super-secret-key', token: 'abc-123' };
    const encrypted = encryptCredential(data);
    const decrypted = decryptCredential(encrypted);
    assert.deepEqual(decrypted, data, 'Decrypted data should match original data');
  });

  await t.test('output format of encryptCredential', () => {
    const data = { foo: 'bar' };
    const encrypted = encryptCredential(data);
    const parts = encrypted.split(':');
    assert.equal(parts.length, 3, 'Output should consist of exactly 3 parts separated by colons');

    const [ivHex, authTagHex, encryptedHex] = parts;
    assert.equal(ivHex.length, 32, 'IV should be 16 bytes (32 hex characters)');
    assert.equal(authTagHex.length, 32, 'Auth tag should be 16 bytes (32 hex characters)');
    assert.ok(encryptedHex.length > 0, 'Encrypted payload should not be empty');

    // Check they are valid hex strings
    assert.match(ivHex, /^[0-9a-f]+$/i, 'IV should be a hex string');
    assert.match(authTagHex, /^[0-9a-f]+$/i, 'Auth tag should be a hex string');
    assert.match(encryptedHex, /^[0-9a-f]+$/i, 'Encrypted payload should be a hex string');
  });

  await t.test('encrypting empty object', () => {
    const data = {};
    const encrypted = encryptCredential(data);
    const decrypted = decryptCredential(encrypted);
    assert.deepEqual(decrypted, data, 'Decrypted data should match original empty object');
  });

  await t.test('encrypting data with different types', () => {
    const data = {
      num: 42,
      bool: true,
      nested: {
        arr: [1, 2, 3],
        nil: null
      },
      str: 'string'
    };
    const encrypted = encryptCredential(data);
    const decrypted = decryptCredential(encrypted);
    assert.deepEqual(decrypted, data, 'Decrypted data should correctly handle various JSON data types');
  });

  await t.test('fails when tampered with payload', () => {
    const data = { sensitive: 'data' };
    const encrypted = encryptCredential(data);
    const parts = encrypted.split(':');

    // Tamper the payload (last part)
    parts[2] = '00' + parts[2].substring(2);
    const tamperedPayload = parts.join(':');

    assert.throws(() => {
      decryptCredential(tamperedPayload);
    }, 'Decryption should fail when payload is tampered');
  });

  await t.test('fails when tampered with auth tag', () => {
    const data = { sensitive: 'data' };
    const encrypted = encryptCredential(data);
    const parts = encrypted.split(':');

    // Tamper the auth tag (middle part)
    parts[1] = '00' + parts[1].substring(2);
    const tamperedAuthTag = parts.join(':');

    assert.throws(() => {
      decryptCredential(tamperedAuthTag);
    }, 'Decryption should fail when auth tag is tampered');
  });

  await t.test('fails when tampered with IV', () => {
    const data = { sensitive: 'data' };
    const encrypted = encryptCredential(data);
    const parts = encrypted.split(':');

    // Tamper the IV (first part)
    parts[0] = '00' + parts[0].substring(2);
    const tamperedIv = parts.join(':');

    assert.throws(() => {
      decryptCredential(tamperedIv);
    }, 'Decryption should fail when IV is tampered');
  });
});
