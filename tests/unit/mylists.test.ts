import { describe, it, expect } from 'vitest';
import { encodeListShare, decodeListShare, formatListWhatsAppText } from '../../src/lib/mylists';

describe('MyLists serialization and WhatsApp formatting', () => {
  it('encodes and decodes custom list with Hindi Unicode and song IDs', () => {
    const original = {
      title: 'संडे आराधना गीत',
      description: 'हमारे चर्च के नियमित गीत',
      songIds: ['hi-aadi-aur-ant-tu-hi-hai', 'hi-aao-hum-yahowa-ka-dhanyawad-kare'],
    };

    const encoded = encodeListShare(original);
    expect(encoded).toBeTruthy();
    expect(typeof encoded).toBe('string');

    const decoded = decodeListShare(encoded);
    expect(decoded).toEqual(original);
  });

  it('formats clean WhatsApp text with song links and import URL', () => {
    const list = {
      id: 'test-1',
      title: 'Youth Fellowship',
      description: 'Friday worship songs',
      songIds: ['song-1', 'song-2'],
      createdAt: 1000,
      updatedAt: 1000,
    };

    const meta = {
      'song-1': { titleNative: 'आदि और अन्त तू ही है', bookNumber: '1', bookId: 'TLBC' },
      'song-2': { titleNative: 'येशु मसीह', bookNumber: '2', bookId: 'TLBC' },
    };

    const wa = formatListWhatsAppText(list, meta, 'https://stutisong.in');
    expect(wa).toContain('*Youth Fellowship*');
    expect(wa).toContain('1. [TLBC #1] आदि और अन्त तू ही है');
    expect(wa).toContain('https://stutisong.in/song/song-1/');
    expect(wa).toContain('import_list=');
  });
});
