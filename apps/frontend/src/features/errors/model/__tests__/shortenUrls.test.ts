import { describe, expect, it } from 'vitest';

import { shortenUrls } from '../shortenUrls';

describe('shortenUrls', () => {
  it.each([
    [
      'could not download https://cdn.example.com/data/A/versions/B/sodium-0.6%2Bmc1.21.jar: connection failed',
      'could not download sodium-0.6+mc1.21.jar: connection failed',
    ],
    ['answered https://example.com/api/?token=1.', 'answered api.'],
    ['could not reach https://example.com/', 'could not reach example.com'],
    ['a bad name http://example.com/%E0%A4%A.jar', 'a bad name %E0%A4%A.jar'],
    ['no address here', 'no address here'],
  ])('should_cut_addresses_when_the_message_is_%j', (message, expected) => {
    expect(shortenUrls(message)).toBe(expected);
  });
});
