'use client';

import { ConfirmButton } from '@/components/confirm-button';
import { deleteNote } from '../actions';

export function DeleteNote({ team, id, title }: { team: string; id: string; title: string }) {
  return (
    <ConfirmButton
      label="Delete note"
      title="Delete this note?"
      description={`“${title}” will be deleted for good. You can’t undo this.`}
      cancelLabel="Keep note"
      action={() => deleteNote(team, id)}
    />
  );
}
