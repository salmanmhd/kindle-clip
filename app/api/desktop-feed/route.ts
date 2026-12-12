import { NextResponse } from 'next/server';
import dbConnect from '@/lib/db';
import { User } from '@/lib/models/User';
import { Book } from '@/lib/models/Book';
import { Highlight } from '@/lib/models/Highlight';

// Read-only feed of a user's highlights for an unattended client (the desktop wallpaper
// script), authenticated with the same per-user token as /api/kindle-sync.
export async function GET(req: Request) {
  const authHeader = req.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return NextResponse.json({ error: 'Missing Authorization: Bearer <token>' }, { status: 401 });
  }

  try {
    await dbConnect();
    const user = await User.findOne({ uploadToken: token }).select('_id').lean();
    if (!user) {
      return NextResponse.json({ error: 'Invalid token' }, { status: 401 });
    }

    const [books, highlights] = await Promise.all([
      Book.find({ userId: user._id }).select('title author').lean(),
      Highlight.find({ userId: user._id, kind: 'highlight', deletedAt: null })
        .select('bookId text favorite')
        .sort({ bookId: 1, locStart: 1 })
        .lean()
    ]);
    const bookById = new Map(books.map(b => [String(b._id), b]));

    return NextResponse.json(
      {
        highlights: highlights.map(h => ({
          text: h.text,
          book: bookById.get(String(h.bookId))?.title ?? '',
          author: bookById.get(String(h.bookId))?.author ?? '',
          favorite: h.favorite
        }))
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error) {
    console.error('Desktop feed error:', error);
    return NextResponse.json({ error: 'Could not load highlights' }, { status: 500 });
  }
}
