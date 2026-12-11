import { isActiveForCommercialActivities } from '@/lib/userMapping';
import { useCallback } from 'react';
import type { FormEvent } from 'react';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import { GripVertical, MessageSquare, Paperclip, Plus, Repeat, Trash2 } from 'lucide-react';
import { MemberAvatar } from './MemberAvatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { PRIOS } from './constants';
import { closed, daysIn, dueState, lead, money, proposalValue, responsible, shortDate, stale } from './model';
import type { Board, Column, Member, Task } from './model';

type CardsProps = {
  board: Board; members: Member[]; now: Date;
  open?: (task: Task) => void;
};

export function TaskCard({ task, board, members, now, open, columnId }: CardsProps & { task: Task; columnId: string }) {
  const drag = useDraggable({ id: task.id, data: { title: task.title } });
  const drop = useDroppable({ id: 'card:' + task.id, data: { cardId: task.id, columnId } });
  const { setNodeRef: setDraggable } = drag;
  const { setNodeRef: setDroppable } = drop;
  const setNode = useCallback((node: HTMLDivElement | null) => {
    setDraggable(node);
    setDroppable(node);
  }, [setDraggable, setDroppable]);
  return <div ref={setNode} className={cn('rounded-lg', drag.isDragging && 'opacity-40',
    drop.isOver && !drag.isDragging && 'shadow-[0_-3px_0_0_hsl(var(--primary))]')}>
    <Card className="relative overflow-hidden">
      <CardContents task={task} board={board} members={members} now={now} open={open} />
      <Button ref={drag.setActivatorNodeRef} variant="ghost" size="icon"
        className="absolute right-1 top-1 h-7 w-7 touch-none cursor-grab text-muted-foreground active:cursor-grabbing"
        {...drag.attributes} {...drag.listeners} aria-label={'Mover ' + task.title}><GripVertical className="h-4 w-4" /></Button>
    </Card>
  </div>;
}

export function CardContents({ task, board, members, now, open }: CardsProps & { task: Task }) {
  const client = lead(task) ? [task.insta, task.especialidade, task.cidade].filter(Boolean).join(' · ') : task.cliente;
  const due = dueState(task, now);
  const priority = PRIOS.find(item => item.id === task.prio) ?? PRIOS[2];
  const checklist = (task.checklist ?? []).filter(item => !lead(task) || item.etapa === task.status);
  const done = checklist.filter(item => item.done).length;
  const assigned = responsible(task).filter(email =>
    isActiveForCommercialActivities(email) && isActiveForCommercialActivities(members.find(member => member.email === email)?.name));
  const value = proposalValue(task.valor);
  const content = <>
    <span className="flex flex-wrap gap-1">
      {lead(task) ? <>
        {task.pacote && <Badge variant="secondary">{task.pacote}</Badge>}
        {task.origem && <Badge variant="outline">{task.origem}</Badge>}
        {task.reuniaoStatus && !closed(task.status) && <Badge variant="outline">Reunião {task.reuniaoStatus.toLowerCase()}</Badge>}
        {task.status === 'perdido' && task.motivoPerda && <Badge variant="outline">{task.motivoPerda}</Badge>}
        {stale(task, now) && <Badge variant="destructive">Parado há {daysIn(task, now)} dias</Badge>}
      </> : <>
        <Badge variant="secondary">{board.tabs.find(tab => tab.id === task.setor)?.name ?? task.setor}</Badge>
        {task.cat && <Badge variant="outline">{task.cat}</Badge>}
        {(priority.id === 'urgente' || priority.id === 'alta') && <Badge variant={priority.id === 'urgente' ? 'destructive' : 'outline'}>{priority.label}</Badge>}
        {(task.serieId || !!task.repetirDias?.length) && <Badge variant="outline"><Repeat className="mr-1 h-3 w-3" /> Recorrente</Badge>}
        {task.status === 'waiting' && task.aguardando && <Badge variant="outline">Aguarda: {task.aguardando}</Badge>}
      </>}
    </span>
    <span className={cn('block break-words text-sm font-semibold', (task.status === 'done' || task.status === 'entregue') && 'text-muted-foreground line-through')}>
      {task.title || (lead(task) ? '(sem nome)' : '(sem título)')}
    </span>
    {client && <span className="block break-words text-xs text-muted-foreground">{client}</span>}
    <span className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {lead(task) ? <>
          {!!value && <strong className="text-foreground">{money(value)}</strong>}
          {task.proxContato && !closed(task.status) && <span className={cn(due === 'late' && 'text-destructive', due === 'today' && 'text-warning')}>Follow-up {shortDate(task.proxContato)}</span>}
          {task.reuniaoData && task.status === 'reuniao' && <span>Reunião {shortDate(task.reuniaoData)}{task.reuniaoHora && ' · ' + task.reuniaoHora}</span>}
        </> : task.prazo && <span className={cn(due === 'late' && 'font-semibold text-destructive', due === 'today' && 'font-semibold text-warning')}>
          {due === 'late' ? 'Atrasada · ' : due === 'today' ? 'Hoje · ' : ''}{shortDate(task.prazo)}{task.hora && ' · ' + task.hora}
        </span>}
        {!!checklist.length && (!lead(task) || !closed(task.status)) && <span className="flex items-center gap-1">
          <Progress className="h-1 w-8" aria-label="Checklist" value={100 * done / checklist.length} />{done}/{checklist.length}
        </span>}
        {!!task.comments?.length && <span className="flex items-center gap-1" title="Comentários"><MessageSquare className="h-3 w-3" />{task.comments.length}</span>}
        {!!task.anexos?.length && <span className="flex items-center gap-1" title="Anexos"><Paperclip className="h-3 w-3" />{task.anexos.length}</span>}
      </span>
      <span className="flex -space-x-1.5">
        {assigned.length ? assigned.slice(0, 4).map(email => {
          const member = members.find(item => item.email === email);
          return <MemberAvatar key={email} name={member?.name ?? email} photo={member?.foto} className="border-2 border-card" />;
        }) : <span title="Sem responsável" className="grid h-5 w-5 place-items-center rounded-full border border-dashed">?</span>}
        {assigned.length > 4 && <span className="grid h-6 w-6 place-items-center rounded-full border bg-muted">+{assigned.length - 4}</span>}
      </span>
    </span>
  </>;
  const className = cn('block w-full min-w-0 space-y-2 rounded-l-md border-l-4 p-3 pr-9 text-left',
    due === 'late' ? 'border-l-destructive bg-destructive/5' : priority.tone, open && 'hover:bg-muted/40');
  return open ? <button type="button" className={className} onClick={() => open(task)}>{content}</button>
    : <div className={className}>{content}</div>;
}

const columnTone: Record<string, string> = {
  todo: 'border-t-blue-500',
  today: 'border-t-primary',
  doing: 'border-t-purple-500',
  waiting: 'border-t-warning',
  done: 'border-t-success',
  novo: 'border-t-blue-500',
  contato: 'border-t-blue-500',
  qualif: 'border-t-yellow-500',
  reuniao: 'border-t-orange-500',
  proposta: 'border-t-purple-500',
  negociacao: 'border-t-purple-500',
  perdido: 'border-t-destructive',
  entregue: 'border-t-success',
};

export function KanbanColumn({ column, items, leadView, board, members, now, open, rename, remove, add, editing, beginEdit, endEdit, loading }:
  CardsProps & {
    column: Column; items: Task[]; leadView: boolean; rename: (name: string) => void; remove?: () => void;
    add: () => void; editing: boolean; loading: boolean; beginEdit: () => void; endEdit: () => void;
  }) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id, disabled: loading, data: { title: column.name } });
  const amount = items.reduce((total, task) => total + proposalValue(task.valor), 0);
  const commit = (name: string) => {
    endEdit();
    if (name.trim() && name.trim() !== column.name) rename(name.trim());
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    commit((event.currentTarget.elements.namedItem('columnName') as HTMLInputElement).value);
  };
  const empty = { done: 'Nada concluído ainda.', perdido: 'Nenhum lead perdido.', entregue: 'Nenhuma venda fechada ainda.' };
  return <section ref={setNodeRef} aria-label={column.name} className={cn(
    'flex w-[min(19rem,calc(100vw-6.5rem))] shrink-0 flex-col rounded-xl border border-t-4 bg-surface transition-colors',
    columnTone[column.id] ?? 'border-t-muted-foreground',
    isOver && 'border-primary/50 bg-surface-2',
  )}>
    <header className="rounded-t-xl border-b bg-card px-3 py-2.5">
      <div className="flex items-center gap-2">
        {editing ? <form className="min-w-0 flex-1" onSubmit={submit}>
          <Input name="columnName" autoFocus defaultValue={column.name} aria-label="Nome da coluna" className="h-8"
            onFocus={event => event.target.select()} onBlur={event => commit(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Escape') { event.preventDefault(); endEdit(); }
            }} />
        </form> : <h2 className="min-w-0 flex-1 break-words text-sm font-semibold">
          <button type="button" disabled={loading} className="text-left hover:underline" title="Clique para renomear" onClick={beginEdit}>{column.name}</button>
        </h2>}
        <Badge variant="secondary">{items.length}</Badge>
        {remove && <Button size="icon" variant="ghost" className="h-7 w-7" aria-label={'Excluir coluna ' + column.name} onClick={remove}>
          <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
        </Button>}
      </div>
      {leadView && amount !== 0 && <p className="mt-1 text-xs text-muted-foreground"><strong className="text-foreground">{money(amount)}</strong> em propostas</p>}
    </header>
    <div className="max-h-[65dvh] min-h-36 space-y-2 overflow-y-auto p-2">
      {items.map(task => <TaskCard key={task.id} task={task} columnId={column.id} board={board} members={members} now={now} open={open} />)}
      {!items.length && <p className="px-1 py-2 text-xs text-muted-foreground">
        {loading ? 'Carregando…' : (empty[column.id as keyof typeof empty] ?? (leadView ? 'Nenhum lead nesta etapa.' : 'Nenhuma tarefa aqui.'))}
      </p>}
      {!closed(column.id) && <Button variant="ghost" disabled={loading} className="w-full justify-start border border-dashed text-muted-foreground" onClick={add}>
        <Plus className="mr-1 h-4 w-4" />{leadView ? 'Novo lead' : 'Adicionar tarefa'}
      </Button>}
    </div>
  </section>;
}
