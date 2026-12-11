import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';

export const selectClass = 'h-10 min-w-0 max-w-full rounded-md border border-input bg-background px-3 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';

export function Choice({ options, value, onChange, label, placeholder, className }: {
  options: (string | { id: string; name: string; disabled?: boolean })[];
  value: string; onChange: (value: string) => void; label: string; placeholder?: string; className?: string;
}) {
  return <select aria-label={label} className={cn(selectClass, className)} value={value} onChange={event => onChange(event.target.value)}>
    {placeholder && <option value="">{placeholder}</option>}
    {options.map(option => typeof option === 'string'
      ? <option key={option} value={option}>{option}</option>
      : <option key={option.id} value={option.id} disabled={option.disabled}>{option.name}</option>)}
  </select>;
}

export function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return <label className={cn('grid min-w-0 gap-1.5 text-sm font-medium', wide && 'sm:col-span-2')}>
    <span>{label}</span>{children}
  </label>;
}

export function AddRow({ placeholder, action, onAdd }: {
  placeholder: string; action: string; onAdd: (text: string) => void;
}) {
  return <form className="flex flex-wrap gap-2" onSubmit={event => {
    event.preventDefault();
    const input = event.currentTarget.elements.namedItem('entry') as HTMLInputElement;
    if (!input.value.trim()) return;
    onAdd(input.value.trim());
    input.value = '';
    input.focus();
  }}>
    <Input className="min-w-32 flex-1" name="entry" aria-label={placeholder} placeholder={placeholder} />
    <Button variant="outline" type="submit">{action}</Button>
  </form>;
}

export type Confirmation = {
  title: string; description: string; details?: ReactNode; label: string; confirm: () => void;
  secondary?: { label: string; run: () => void };
};

export function Confirm({ value, onClose }: { value: Confirmation | null; onClose: () => void }) {
  return <AlertDialog open={!!value} onOpenChange={open => { if (!open) onClose(); }}>
    <AlertDialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-auto">
      <AlertDialogHeader>
        <AlertDialogTitle>{value?.title}</AlertDialogTitle>
        <AlertDialogDescription>{value?.description}</AlertDialogDescription>
      </AlertDialogHeader>
      {value?.details}
      <AlertDialogFooter>
        {value?.secondary && <Button variant="outline" onClick={() => { onClose(); value.secondary?.run(); }}>
          {value.secondary.label}
        </Button>}
        <AlertDialogCancel>Cancelar</AlertDialogCancel>
        <AlertDialogAction onClick={value?.confirm}>{value?.label}</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
