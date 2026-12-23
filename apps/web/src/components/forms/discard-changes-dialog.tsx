'use client';

import { useTranslations } from 'next-intl';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@p01/ui';

export function DiscardChangesDialog({
  open,
  onOpenChange,
  onDiscard,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onDiscard: () => void;
}) {
  const common = useTranslations('common');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" closeLabel={common('close')}>
        <DialogHeader>
          <DialogTitle>{common('discardTitle')}</DialogTitle>
          <DialogDescription>{common('discardBody')}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {common('keepEditing')}
          </Button>
          <Button type="button" variant="destructive" onClick={onDiscard}>
            {common('discardConfirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
