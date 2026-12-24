import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PageHeading } from '@/components/page-heading';
import { createNote } from '@/features/notes/actions';
import { NoteForm } from '@/features/notes/components/note-form';
import { NoteList } from '@/features/notes/components/note-list';
import { firstValue } from '@/lib/search-params';

export const metadata: Metadata = { title: 'Notes' };

async function Notes({ params, searchParams }: PageProps<'/t/[team]/notes'>) {
  const [{ team }, { before }] = await Promise.all([params, searchParams]);
  return (
    <>
      <NoteForm
        action={createNote.bind(null, team)}
        submitLabel="Add note"
        savedMessage="Note added."
      />
      <NoteList team={team} before={firstValue(before)} />
    </>
  );
}

export default function NotesPage(props: PageProps<'/t/[team]/notes'>) {
  return (
    <>
      <PageHeading>Notes</PageHeading>
      <Suspense fallback={<p role="status">Loading your notes…</p>}>
        <Notes {...props} />
      </Suspense>
    </>
  );
}
