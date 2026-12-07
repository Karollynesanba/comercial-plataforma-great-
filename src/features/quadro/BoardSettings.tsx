import { useState } from 'react';
import { MemberPhoto } from './MemberPhoto';
import { ArrowDown, ArrowUp, Lock, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { DEFAULT_BOARD } from './constants';
import { closed, normalizeBoard, responsible } from './model';
import type { Board, Column, Member, Tab, Task } from './model';
import { AddRow, Confirm } from './QuadroFields';
import type { Confirmation } from './QuadroFields';

const reorder = <T,>(items: T[], index: number, step: number) => {
  const output = [...items];
  [output[index], output[index + step]] = [output[index + step], output[index]];
  return output;
};

export function BoardSettings({ board, tasks, onClose, onSave }: {
  board: Board; tasks: Task[]; onClose: () => void; onSave: (board: Board) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState(board);
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [categoryText, setCategoryText] = useState<Record<string, string>>({});
  const patch = <K extends keyof Board>(key: K, value: Board[K]) => setDraft(previous => ({ ...previous, [key]: value }));

  function removeTab(tab: Tab) {
    const count = tasks.filter(task => task.setor === tab.id).length;
    if (count) { setNotice('A aba “' + tab.name + '” tem ' + count + (count === 1 ? ' card' : ' cards') + '. Mova ou exclua antes de remover a aba.'); return; }
    patch('tabs', draft.tabs.filter(item => item.id !== tab.id));
    setNotice('');
  }

  function colRows(key: 'cols' | 'onbCols') {
    const cols = draft[key];
    const active = cols.filter(column => !closed(column.id));
    function add(name: string) {
      const column = { id: 'c-' + crypto.randomUUID(), name };
      patch(key, [...active, column, ...cols.filter(item => closed(item.id))]);
    }
    const change = (id: string, name: string) => patch(key, cols.map(column => column.id === id ? { ...column, name } : column));
    const remove = (column: Column) => patch(key, cols.filter(item => item.id !== column.id));
    return <>
      {cols.map((column, index) => <div className="flex items-center gap-1.5" key={column.id}>
        <Input aria-label="Nome da coluna" value={column.name} onChange={event => change(column.id, event.target.value)} />
        {closed(column.id) ? <span className="flex shrink-0 items-center gap-1 px-2 text-xs text-muted-foreground">
          <Lock className="h-3.5 w-3.5" /> Coluna fixa
        </span> : <>
          <OrderButtons name={column.name} up={index > 0} down={index < active.length - 1}
            move={step => patch(key, reorder(cols, index, step))} />
          <Button size="icon" variant="ghost" disabled={active.length <= 1} aria-label={'Excluir coluna ' + column.name}
            onClick={() => remove(column)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
        </>}
      </div>)}
      <AddRow onAdd={add} placeholder="Nome da nova coluna" action="Adicionar coluna" />
    </>;
  }

  async function save() {
    setSaving(true);
    const value = normalizeBoard({
      ...draft,
      tabs: draft.tabs.map(tab => ({
        ...tab, cats: categoryText[tab.id] === undefined ? tab.cats
          : [...new Set(categoryText[tab.id].split(',').map(category => category.trim()).filter(Boolean))],
      })),
    });
    const blocked = board.tabs.find(tab => tasks.some(task => task.setor === tab.id) && !value.tabs.some(item => item.id === tab.id));
    if (blocked) {
      setNotice('A aba “' + blocked.name + '” ainda tem cards. Mova ou exclua antes de remover a aba.');
    } else if (await onSave(value)) {
      onClose();
    } else {
      setNotice('Falha ao salvar o quadro.');
    }
    setSaving(false);
  }

  return <Dialog open onOpenChange={open => { if (!open && !saving) onClose(); }}>
    <DialogContent className="block max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto sm:max-w-3xl">
      <DialogHeader className="mb-5 text-left">
        <DialogTitle>Editar abas e colunas</DialogTitle>
        <DialogDescription>Excluir uma coluna leva os cards dela para a primeira coluna.</DialogDescription>
      </DialogHeader>
      <fieldset disabled={saving} className="space-y-5">
        <section className="space-y-2">
          <h3 className="font-semibold">Abas</h3>
          {draft.tabs.map((tab, index) => <div className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-1.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_auto_auto_auto]" key={tab.id}>
            <Input aria-label="Nome da aba" value={tab.name} onChange={event => patch('tabs', draft.tabs.map(item =>
              item.id === tab.id ? { ...item, name: event.target.value } : item))} />
            <div className="col-span-4 col-start-1 row-start-2 sm:col-span-1 sm:col-start-2 sm:row-start-1">
              {tab.id === 'onb' ? <p className="text-xs text-muted-foreground">Aba do funil de vendas (cards de leads)</p>
                : <Input aria-label="Categorias da aba" placeholder="Categorias separadas por vírgula"
                  value={categoryText[tab.id] ?? tab.cats.join(', ')}
                  onChange={event => setCategoryText(previous => ({ ...previous, [tab.id]: event.target.value }))} />}
            </div>
            <OrderButtons name={tab.name} up={index > 0} down={index < draft.tabs.length - 1}
              move={step => patch('tabs', reorder(draft.tabs, index, step))} />
            <Button size="icon" variant="ghost" disabled={draft.tabs.length <= 1} aria-label={'Excluir aba ' + tab.name}
              onClick={() => removeTab(tab)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
          </div>)}
          <AddRow placeholder="Nome da nova aba" action="Adicionar aba" onAdd={name => patch('tabs', [
            ...draft.tabs, { id: 'a-' + crypto.randomUUID(), name, cats: ['Geral', 'Outros'] },
          ])} />
        </section>
        <section className="space-y-2 border-t pt-4">
          <h3 className="font-semibold">Colunas das abas de tarefas</h3>{colRows('cols')}
        </section>
        <section className="space-y-2 border-t pt-4">
          <h3 className="font-semibold">Etapas do Funil de vendas</h3>{colRows('onbCols')}
        </section>
      </fieldset>
      <p className="my-3 text-sm text-muted-foreground">Clique no nome de uma coluna no quadro para renomeá-la.</p>
      {notice && <p role="status" className="my-3 text-sm text-primary">{notice}</p>}
      <DialogFooter className="gap-2 sm:justify-between sm:space-x-0">
        <Button variant="outline" disabled={saving} onClick={() => {
          setDraft(DEFAULT_BOARD);
          setCategoryText({});
          setNotice('Padrão restaurado. Clique em Salvar para aplicar.');
        }}>Restaurar padrão</Button>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" disabled={saving} onClick={onClose}>Cancelar</Button>
          <Button disabled={saving} onClick={() => void save()}>Salvar</Button>
        </div>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}

function OrderButtons({ name, up, down, move }: { name: string; up: boolean; down: boolean; move: (step: number) => void }) {
  return <>
    <Button size="icon" variant="outline" aria-label={'Subir ' + name} disabled={!up} onClick={() => move(-1)}><ArrowUp className="h-4 w-4" /></Button>
    <Button size="icon" variant="outline" aria-label={'Descer ' + name} disabled={!down} onClick={() => move(1)}><ArrowDown className="h-4 w-4" /></Button>
  </>;
}

export function TeamSettings({ members, externalTeam, tasks, onSave, onPhoto, onClose }: {
  members: Member[]; externalTeam: Member[]; tasks: Task[]; onSave: (team: Member[]) => Promise<boolean>;
  onPhoto: (email: string, photo?: string) => Promise<boolean>; onClose: () => void;
}) {
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [notice, setNotice] = useState('');
  return <>
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-auto">
        <DialogHeader>
          <DialogTitle>Equipe comercial</DialogTitle>
          <DialogDescription>Gerencie as fotos dos responsáveis e cadastre integrantes sem login.</DialogDescription>
        </DialogHeader>
        {members.map(member => {
          const open = tasks.filter(task => !closed(task.status) && responsible(task).includes(member.email)).length;
          const remove = async () => {
            if (await onSave(externalTeam.filter(item => item.email !== member.email)) && member.foto) {
              await onPhoto(member.email);
            }
          };
          return <div key={member.email} className="flex flex-wrap items-center gap-2 rounded-md border p-2 text-sm">
            <strong className="flex-1">{member.name}</strong>
            <span className="text-muted-foreground">{open ? open + (open === 1 ? ' aberto' : ' abertos') : 'Sem cards'}</span>
            <MemberPhoto member={member} onSave={onPhoto} />
            {externalTeam.some(item => item.email === member.email) && <Button variant="ghost" size="sm" onClick={() => {
              if (!open) remove();
              else setConfirmation({
                title: 'Remover ' + member.name + '?', description: 'Cards em aberto: ' + open,
                label: 'Remover mesmo', confirm: remove,
              });
            }}>Remover</Button>}
          </div>;
        })}
        {!members.length && <p className="text-sm text-muted-foreground">Nenhuma pessoa cadastrada.</p>}
        <AddRow placeholder="Nome e sobrenome" action="Adicionar" onAdd={name => {
          const normalized = name.replace(/\s+/g, ' ');
          if (members.some(member => member.name.toLowerCase() === normalized.toLowerCase())) {
            setNotice('Essa pessoa já está na equipe.');
            return;
          }
          setNotice('');
          void onSave([...externalTeam, { name: normalized, email: 'p-' + crypto.randomUUID() }]);
        }} />
        {notice && <p role="status" className="text-sm text-destructive">{notice}</p>}
        <DialogFooter><Button onClick={onClose}>Fechar</Button></DialogFooter>
      </DialogContent>
    </Dialog>
    <Confirm value={confirmation} onClose={() => setConfirmation(null)} />
  </>;
}
