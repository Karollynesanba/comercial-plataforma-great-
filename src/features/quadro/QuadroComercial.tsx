import { useState } from 'react';
import { toast } from 'sonner';
import {
  DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, closestCorners,
  pointerWithin, useSensor, useSensors,
} from '@dnd-kit/core';
import { AlertTriangle, KanbanSquare, Plus, Search, Settings2, Users } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/contexts/AuthContext';
import { isActiveForCommercialActivities, TEAM_USERS } from '@/lib/userMapping';
import { BoardSettings, TeamSettings } from './BoardSettings';
import { ORIGENS, PACOTES, PRIOS } from './constants';
import { CardContents, KanbanColumn } from './Kanban';
import { cardColumn, closed, columnsKey, copyCard, dateKey, dueState, lead, newCard, pending, responsible, sortCards } from './model';
import type { Board, Column, Member, Task } from './model';
import { Choice, Confirm } from './QuadroFields';
import type { Confirmation } from './QuadroFields';
import { closingConfirmation } from './closingConfirmation';
import { TaskEditor } from './TaskEditor';
import { useQuadro } from './useQuadro';
import styles from './QuadroComercial.module.css';

const boardTitle = 'Quadro Comercial';
const tabAll = { id: 'all', name: 'Todos', cats: [] };
type Filters = { query: string; member: string; priority: string; origin: string; package: string; mine: boolean; date: '' | 'late' | 'today' };
const initialFilters: Filters = { query: '', member: '', priority: '', origin: '', package: '', mine: false, date: '' };
const textKey = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

function savedTab() {
  try { return window.localStorage.getItem('great-com-view') ?? 'onb'; }
  catch { return 'onb'; }
}

export default function QuadroComercial() {
  const { user } = useAuth();
  const userId = user?.id;
  const data = useQuadro(userId);
  const [view, setView] = useState(savedTab);
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [edit, setEdit] = useState<{ id: string; newTask?: Task }>();
  const [settings, setSettings] = useState(false);
  const [teamOpen, setTeamOpen] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [editingColumn, setEditingColumn] = useState<string>();
  const [dragging, setDragging] = useState<string>();
  const { tasks, board, now, ready, persist } = data;
  const tabs = [tabAll, ...board.tabs];
  const tab = tabs.find(item => item.id === view) ?? tabAll;
  const colsKey = columnsKey(tab.id);
  const columns = board[colsKey];
  const isLead = tab.id === 'onb';
  const loginEmail = user?.email.trim().toLowerCase() ?? '';
  const profile = data.profiles.find(member => member.id === userId)
    ?? data.profiles.find(member => member.email === loginEmail);
  const me: Member = {
    email: profile?.email ?? loginEmail,
    name: user?.name || profile?.name || loginEmail || 'Alguém da equipe',
  };
  const profileEmails = new Set(data.profiles.map(profile => profile.email));
  const externalTeam = data.team.filter(member => !profileEmails.has(member.email.toLowerCase()));
  const people = [...data.profiles, ...externalTeam];
  const carlos = TEAM_USERS.CARLOS_ANDRE;
  const activityTeam = [carlos, ...Object.values(TEAM_USERS).filter(member => member.activeForActivities === false)];
  for (const member of activityTeam) {
    if (!people.some(person => person.email === member.email)) {
      people.push({ email: member.email, name: member.name, commercial_role: member.role });
    }
  }
  const members = (me.email && !people.some(member => member.email === me.email) ? [...people, me] : people)
    .map(member => ({ ...member, foto: data.photos[member.email] }));
  const assignableMembers = members.filter(member => isActiveForCommercialActivities(member.email));
  const day = dateKey(now);
  const canEdit = !!userId && ready;
  const canCreate = canEdit && (tab.id !== 'all' || board.tabs.length > 0);
  const filter = <K extends keyof Filters>(key: K, value: Filters[K]) =>
    setFilters(previous => ({ ...previous, [key]: value }));
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 170, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  );
  const visible = tasks.filter(task => !task.visivelEm || task.visivelEm <= day);
  const inTab = (task: Task, id: string) => id === 'all' ? !lead(task) : task.setor === id;
  const tabTasks = visible.filter(task => inTab(task, tab.id));
  const search = textKey(filters.query.trim());
  const filtered = tabTasks.filter(task => {
    const people = responsible(task);
    return (!search || textKey([task.title, task.cliente, task.desc, task.insta, task.cidade, task.whats, task.especialidade].join(' ')).includes(search)) &&
      (!filters.member || (filters.member === '__none' ? !people.length : people.includes(filters.member))) &&
      (!filters.priority || (task.prio ?? 'media') === filters.priority) &&
      (!filters.mine || people.includes(me.email)) &&
      (!filters.date || dueState(task, now) === filters.date) &&
      (!isLead || ((!filters.origin || task.origem === filters.origin) && (!filters.package || task.pacote === filters.package)));
  });
  const active = tasks.find(task => task.id === dragging);
  const draft = edit?.newTask ?? tasks.find(task => task.id === edit?.id);

  function switchTab(id: string) {
    setView(id);
    setEditingColumn(undefined);
    try { window.localStorage.setItem('great-com-view', id); } catch { /* session-only preference */ }
  }

  function create(status?: string) {
    if (!canCreate) return;
    const sector = tab.id !== 'all' ? tab.id : board.tabs.find(item => item.id !== 'onb')?.id ?? board.tabs[0].id;
    const task = newCard(board, sector, me, status);
    setEdit({ id: task.id, newTask: task });
  }

  const open = (task: Task) => setEdit({ id: task.id });
  function move(task: Task, status: string, beforeId?: string) {
    if (!canEdit || task.id === beforeId || !board[columnsKey(task.setor)].some(column => column.id === status)) return;
    const changedColumn = status !== task.status;
    const run = async () => {
      if (await data.move(task.id, status, beforeId) && changedColumn && status === 'perdido' && !task.motivoPerda) open(task);
    };
    if (changedColumn && lead(task) && status === 'entregue' && pending(task).length) {
      setConfirmation(closingConfirmation(task, board, () => { void run(); }, () => open(task)));
    } else void run();
  }

  async function duplicate(task: Task, count: number) {
    if (count === 1) {
      const copy = copyCard(task, board, me.name);
      setEdit({ id: copy.id, newTask: copy });
      return true;
    }
    const copies = Array.from({ length: count }, (_, index) => copyCard(task, board, me.name, ' (' + (index + 2) + ')'));
    if (!await data.persistBatch(copies, 'Falha ao duplicar os cards.')) return false;
    setEdit(undefined);
    toast.success(count + ' cópias criadas.');
    return true;
  }

  const changeColumns = (next: Column[], extra?: (board: Board) => void) => {
    const value = { ...board, [colsKey]: next };
    void data.updateBoard(value).then(saved => { if (saved) extra?.(value); });
  };

  function addColumn() {
    const id = 'c-' + crypto.randomUUID();
    const normal = columns.filter(column => !closed(column.id));
    changeColumns([...normal, { id, name: 'Nova coluna' }, ...columns.filter(column => closed(column.id))],
      () => setEditingColumn(id));
  }

  function removeColumn(column: Column) {
    const next = columns.filter(item => item.id !== column.id);
    const first = next[0].name;
    setConfirmation({
      title: 'Excluir coluna “' + column.name + '”?',
      description: 'Os cards desta coluna serão movidos para “' + first + '”.',
      label: 'Excluir coluna',
      confirm: () => changeColumns(next),
    });
  }

  return <section className={styles.page} aria-labelledby="quadro-heading">
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 id="quadro-heading" className="flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground">
            <KanbanSquare className="h-6 w-6 text-primary" aria-hidden /> {boardTitle}
          </h1>
          {user && <p className="mt-1 text-sm text-muted-foreground">Você: <span className="font-medium">{me.name}</span></p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={!canEdit} onClick={() => setTeamOpen(true)}>
            <Users className="mr-2 h-4 w-4" /> Equipe
          </Button>
          <Button variant="outline" disabled={!canEdit} onClick={() => setSettings(true)}>
            <Settings2 className="mr-2 h-4 w-4" /> Editar abas e colunas
          </Button>
          <Button disabled={!canCreate} onClick={() => create()}>
            <Plus className="mr-2 h-4 w-4" /> {isLead || (tab.id === 'all' && board.tabs.every(item => item.id === 'onb')) ? 'Novo lead' : 'Nova tarefa'}
          </Button>
        </div>
      </header>
      {data.error && <Alert variant="destructive">
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>Aviso</AlertTitle>
        <AlertDescription className="flex flex-wrap items-center gap-2">
          {data.error}
          <Button size="sm" variant="outline" onClick={() => { data.setError(''); data.refresh(); }}>Fechar aviso</Button>
        </AlertDescription>
      </Alert>}
      <Tabs value={tab.id} onValueChange={switchTab}>
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <TabsList className="h-auto shrink-0 bg-muted/80" aria-label="Abas do quadro">
            {tabs.map(item => <TabsTrigger key={item.id} value={item.id}
              onDoubleClick={() => { if (canEdit && item.id !== 'all') setSettings(true); }}>
              {item.name}<Badge variant="secondary" className="ml-1">{visible.filter(task => !closed(task.status) && inTab(task, item.id)).length}</Badge>
            </TabsTrigger>)}
          </TabsList>
          {canEdit && <Button variant="ghost" className="shrink-0" onClick={() => setSettings(true)}><Plus className="mr-1 h-4 w-4" /> Aba</Button>}
        </div>
        <TabsContent value={tab.id} className="mt-4 space-y-5">
          <Card className="space-y-3 p-3">
            <div className="flex flex-wrap gap-2">
              <div className="relative min-w-[min(100%,14rem)] flex-1">
                <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input type="search" aria-label="Buscar" placeholder="Buscar por tarefa, lead ou cliente" className="pl-9"
                  value={filters.query} onChange={event => filter('query', event.target.value)} />
              </div>
              <Choice label="Filtrar por responsável" placeholder="Todos os responsáveis"
                options={[{ id: '__none', name: 'Sem responsável' }, ...assignableMembers.map(member => ({ id: member.email, name: member.name }))]}
                value={filters.member} onChange={value => filter('member', value)} />
              <Choice label="Filtrar por prioridade" placeholder="Todas as prioridades"
                options={PRIOS.map(item => ({ id: item.id, name: item.label }))} value={filters.priority} onChange={value => filter('priority', value)} />
              {isLead && <>
                <Choice label="Filtrar por origem do lead" placeholder="Todas as origens" options={ORIGENS} value={filters.origin} onChange={value => filter('origin', value)} />
                <Choice label="Filtrar por pacote" placeholder="Todos os pacotes" options={Object.keys(PACOTES)} value={filters.package} onChange={value => filter('package', value)} />
              </>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant={filters.mine ? 'default' : 'outline'} aria-pressed={filters.mine} disabled={!me.email}
                onClick={() => filter('mine', !filters.mine)}>
                Minhas tarefas <Badge variant="secondary" className="ml-1">{tabTasks.filter(task => !closed(task.status) && responsible(task).includes(me.email)).length}</Badge>
              </Button>
              {(['late', 'today'] as const).map(date => <Button key={date} size="sm"
                variant={filters.date === date ? 'default' : 'outline'} aria-pressed={filters.date === date}
                onClick={() => filter('date', filters.date === date ? '' : date)}>
                {date === 'late' ? (isLead ? 'Follow-up atrasado / parado' : 'Atrasadas') : (isLead ? 'Follow-up hoje' : 'Vencem hoje')}
                <Badge variant="secondary" className="ml-1">{tabTasks.filter(task => dueState(task, now) === date).length}</Badge>
              </Button>)}
              <div className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
                <span role="status">{data.saving ? 'Salvando…' : data.connection}</span>
                {data.connection.startsWith('Falha') && <Button size="sm" variant="ghost" onClick={data.refresh}>Tentar de novo</Button>}
              </div>
            </div>
          </Card>
          <DndContext sensors={sensors} collisionDetection={args => {
            const pointer = pointerWithin(args);
            if (args.pointerCoordinates) {
              const card = pointer.find(hit => String(hit.id).startsWith('card:'));
              return card ? [card] : pointer;
            }
            return closestCorners(args);
          }} onDragStart={event => setDragging(String(event.active.id))}
            onDragCancel={() => setDragging(undefined)}
            onDragEnd={event => {
              setDragging(undefined);
              const task = tasks.find(item => item.id === event.active.id);
              if (task && event.over) {
                const target = event.over.data.current;
                move(task, target?.columnId ?? String(event.over.id), target?.cardId);
              }
            }}>
            <div className="custom-scrollbar flex min-w-0 items-start gap-3 overflow-x-auto pb-4" aria-label={tab.name}>
              {columns.map(column => <KanbanColumn key={colsKey + column.id} column={column} board={board}
                items={filtered.filter(task => cardColumn(task, columns) === column.id).sort(sortCards)}
                leadView={isLead} members={members} now={now} open={open} loading={!ready}
                rename={name => changeColumns(columns.map(item => item.id === column.id ? { ...item, name } : item))}
                remove={canEdit && !closed(column.id) && columns.filter(item => !closed(item.id)).length > 1 ? () => removeColumn(column) : undefined}
                add={() => create(column.id)} editing={editingColumn === column.id}
                beginEdit={() => setEditingColumn(column.id)} endEdit={() => setEditingColumn(undefined)} />)}
              {canEdit && <Button variant="outline" className="shrink-0" onClick={addColumn}><Plus className="mr-1 h-4 w-4" /> Nova coluna</Button>}
            </div>
            <DragOverlay>{active && <Card className="shadow-xl"><CardContents task={active} board={board} members={members} now={now} /></Card>}</DragOverlay>
          </DndContext>
        </TabsContent>
      </Tabs>
    </div>
    {canEdit && settings && <BoardSettings board={board} tasks={tasks} onClose={() => setSettings(false)} onSave={data.updateBoard} />}
    {canEdit && teamOpen && <TeamSettings members={assignableMembers} externalTeam={externalTeam} tasks={tasks} onSave={data.updateTeam} onPhoto={data.updatePhoto} onClose={() => setTeamOpen(false)} />}
    {canEdit && draft && <TaskEditor key={draft.id} initial={draft} series={tasks.find(task => task.id === draft.serieId)}
      fresh={!!edit?.newTask} board={board} members={members} me={me} error={data.error}
      onClose={() => setEdit(undefined)} persist={persist} erase={data.erase} report={data.report} removeUnused={data.removeUnused}
      duplicate={duplicate} />}
    <Confirm value={confirmation} onClose={() => setConfirmation(null)} />
  </section>;
}
