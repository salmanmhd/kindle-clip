import { describe, it, expect } from 'vitest';
import mongoose from 'mongoose';
import { GET } from '@/app/api/desktop-feed/route';
import { User } from '@/lib/models/User';
import { Book } from '@/lib/models/Book';
import { Highlight } from '@/lib/models/Highlight';

const call = (token?: string) =>
  GET(new Request('http://localhost/api/desktop-feed', {
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  }));

async function seed(email: string, token: string, texts: string[]) {
  const user = await User.create({ email, passwordHash: 'x', unsubscribeToken: email, uploadToken: token });
  const book = await Book.create({ userId: user._id, title: `Book of ${email}`, author: 'A', titleKey: email });
  for (const [i, text] of texts.entries()) {
    await Highlight.create({
      userId: user._id, bookId: book._id, kind: 'highlight', text, normText: text,
      textHash: text, locStart: i, locEnd: i,
      deletedAt: text.startsWith('deleted') ? new Date() : null
    });
  }
}

describe('GET /api/desktop-feed', () => {
  it('rejects a missing or wrong token', async () => {
    await seed('a@test.dev', 'token-a', ['mine']);
    expect((await call()).status).toBe(401);
    expect((await call('nope')).status).toBe(401);
  });

  it("returns only the token owner's highlights, without deleted ones", async () => {
    await seed('a@test.dev', 'token-a', ['mine', 'deleted one']);
    await seed('b@test.dev', 'token-b', ['theirs']);

    const res = await call('token-a');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      highlights: [{ text: 'mine', book: 'Book of a@test.dev', author: 'A', favorite: false }]
    });
  });
});
