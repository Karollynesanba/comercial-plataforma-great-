import { useId, useRef, useState } from 'react';
import { Maximize2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';

function checklistLines(text: string) {
  const marker = /^\s*(?:[-*•·▪◦‣–—>✓✔☐☑□■●○]+|\[[ xX✓]?\]|\(?\d{1,3}[.)\-:](?=\s)|[a-zA-Z][.)](?=\s))\s*/;
  return text.split(/\r\n|\n|\r/).map(line => {
    while (marker.test(line)) line = line.replace(marker, '');
    return line.trim();
  }).filter(Boolean);
}

export function ChecklistAdd({ label, onAdd }: { label: string; onAdd: (lines: string[]) => void }) {
  const input = useRef<HTMLTextAreaElement>(null);
  const add = (value: string) => {
    const items = checklistLines(value);
    if (!items.length || !input.current) return;
    onAdd(items);
    input.current.value = '';
    input.current.focus();
  };

  return <form className="flex flex-wrap items-start gap-2" onSubmit={event => {
    event.preventDefault();
    add(input.current?.value ?? '');
  }}>
    <Textarea ref={input} rows={1} className="min-h-10 min-w-32 flex-1" aria-label={label}
      placeholder={label + ' ou cole uma lista, com um item por linha'}
      onKeyDown={event => {
        if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
        event.preventDefault();
        add(event.currentTarget.value);
      }}
      onPaste={event => {
        const text = event.clipboardData.getData('text/plain');
        if (!/[\r\n]/.test(text.trim())) return;
        event.preventDefault();
        add(text);
      }} />
    <Button variant="outline" type="submit">Adicionar</Button>
  </form>;
}

function grow(input: HTMLTextAreaElement) {
  input.style.height = 'auto';
  input.style.height = input.scrollHeight + 2 + 'px';
}

export function DescriptionField({ label, title, placeholder, value, onChange }: {
  label: string; title: string; placeholder: string; value: string; onChange: (value: string) => void;
}) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  return <div className="grid min-w-0 gap-1.5 sm:col-span-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <Dialog open={expanded} onOpenChange={setExpanded}>
        <DialogTrigger asChild>
          <Button size="sm" variant="ghost"><Maximize2 className="mr-1 h-4 w-4" />Tela cheia</Button>
        </DialogTrigger>
        <DialogContent className="flex h-[92dvh] w-[calc(100%-1.5rem)] max-w-none flex-col sm:w-[92vw]">
          <DialogHeader className="pr-6 text-left">
            <DialogTitle>{title || label}</DialogTitle>
            <DialogDescription>{label} em tela cheia</DialogDescription>
          </DialogHeader>
          <Textarea aria-label={label + ' em tela cheia'} placeholder={placeholder} value={value}
            className="min-h-0 flex-1 resize-none text-base" onChange={event => onChange(event.target.value)} />
          <DialogFooter><Button onClick={() => setExpanded(false)}>Fechar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
    <Textarea id={id} value={value} placeholder={placeholder} className="max-h-[60dvh]"
      onFocus={event => grow(event.currentTarget)}
      onChange={event => { onChange(event.target.value); grow(event.currentTarget); }}
      onBlur={event => { event.currentTarget.style.height = ''; }} />
  </div>;
}
