import Link from 'next/link';
import { listNotes } from '../data';

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' });

export async function NoteList({ team, before }: { team: string; before?: string | undefined }) {
  const { notes, next } = await listNotes(team, before);
  if (notes.length === 0) {
    return (
      <p className="border-y border-border py-10">
        {before
          ? 'There are no older notes.'
          : 'Your team has no notes yet. Write the first one above.'}
      </p>
    );
  }
  return (
    <div className="space-y-6">
      <ul className="divide-y divide-border border-y border-border">
        {notes.map((note) => (
          <li key={note.id} className="py-4">
            <Link
              href={`/t/${team}/notes/${note.id}`}
              className="font-medium break-words text-primary underline-offset-4 hover:underline"
            >
              {note.title}
            </Link>
            <p className="text-sm text-muted-foreground">
              Updated{' '}
              <time dateTime={note.updatedAt.toISOString()}>
                {dateFormat.format(note.updatedAt)}
              </time>
            </p>
            {note.body && <p className="mt-1 line-clamp-2 break-words">{note.body}</p>}
          </li>
        ))}
      </ul>
      {next && (
        <Link href={`/t/${team}/notes?before=${next}`} className="underline underline-offset-4">
          Older notes
        </Link>
      )}
    </div>
  );
}
