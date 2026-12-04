import { useState } from 'react';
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
import { BoardSettings, TeamSettings } from './BoardSettings';
import { ORIGENS, PACOTES, PRIOS } from './constants';
import { CardContents, KanbanColumn } from './Kanban';
import { closed, columnsKey, copyCard, dateKey, dueState, lead, newCard, pending, responsible, sortCards, statusPatch } from './model';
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
  const { user, supabaseUser, isLocalSession, logout } = useAuth();
  const data = useQuadro(isLocalSession ? undefined : supabaseUser?.id);
  const [view, setView] = useState(savedTab);
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [edit, setEdit] = useState<{ id: string; newTask?: Task }>();
  const [settings, setSettings] = useState(false);
  const [teamOpen, setTeamOpen] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [editingColumn, setEditingColumn] = useState<string>();
  const [dragging, setDragging] = useState<string>();
  const { tasks, board, now, readOnly, ready, persist } = data;
  const tabs = [tabAll, ...board.tabs];
  const tab = tabs.find(item => item.id === view) ?? tabAll;
  const colsKey = columnsKey(tab.id);
  const columns = board[colsKey];
  const isLead = tab.id === 'onb';
  const me: Member = {
    email: (supabaseUser?.email ?? user?.email ?? '').toLowerCase(),
    name: user?.name || supabaseUser?.email || 'Alguém da equipe',
  };
  const loggedIn = !!(user || supabaseUser);
  const profileEmails = new Set(data.profiles.map(profile => profile.email));
  const externalTeam = data.team.filter(member => !profileEmails.has(member.email.toLowerCase()));
  const members = [...data.profiles, ...externalTeam];
  const day = dateKey(now);
  const canEdit = !isLocalSession && ready && data.accessChecked && !readOnly;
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
  const firstColumn = columns[0].id;
  const columnIds = new Set(columns.map(column => column.id));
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
  function move(task: Task, status: string) {
    if (!canEdit || status === task.status || !board[columnsKey(task.setor)].some(column => column.id === status)) return;
    const run = async () => {
      if (await persist(task, statusPatch(task, status)) && status === 'perdido' && !task.motivoPerda) open(task);
    };
    if (lead(task) && status === 'entregue' && pending(task).length) {
      setConfirmation(closingConfirmation(task, board, () => { void run(); }, () => open(task)));
    } else void run();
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
          {loggedIn && <p className="mt-1 text-sm text-muted-foreground">Você: <span className="font-medium">{me.name}</span></p>}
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
      {isLocalSession && <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>Entre novamente para usar o Quadro</AlertTitle>
        <AlertDescription className="flex flex-wrap items-center gap-2">
          Esta sessão é local. Entre com sua conta do Comercial para validar a sessão no Supabase.
          <Button size="sm" variant="outline" onClick={() => void logout()}>Entrar novamente</Button>
        </AlertDescription>
      </Alert>}
      {!isLocalSession && readOnly && <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>Acesso só de leitura</AlertTitle>
        <AlertDescription>Seu acesso a este quadro é só de leitura.</AlertDescription>
      </Alert>}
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
                options={[{ id: '__none', name: 'Sem responsável' }, ...members.map(member => ({ id: member.email, name: member.name }))]}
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
              <span role="status" className="ml-auto text-xs text-muted-foreground">{!isLocalSession && (data.saving ? 'Salvando…' : data.connection)}</span>
            </div>
          </Card>
          {isLocalSession ? null : !ready ? <Card className="p-5 text-sm text-muted-foreground">
            {data.error || readOnly ? 'Não foi possível carregar o quadro.' : 'Carregando…'}
          </Card> : <DndContext sensors={sensors} collisionDetection={args => {
            const pointer = pointerWithin(args);
            return pointer.length ? pointer : args.pointerCoordinates ? [] : closestCorners(args);
          }} onDragStart={event => setDragging(String(event.active.id))}
            onDragCancel={() => setDragging(undefined)}
            onDragEnd={event => {
              setDragging(undefined);
              const task = tasks.find(item => item.id === event.active.id);
              if (task && event.over) move(task, String(event.over.id));
            }}>
            <div className="custom-scrollbar flex min-w-0 items-start gap-3 overflow-x-auto pb-4" aria-label={tab.name}>
              {columns.map(column => <KanbanColumn key={colsKey + column.id} column={column} board={board}
                items={filtered.filter(task => (columnIds.has(task.status) ? task.status : firstColumn) === column.id).sort(sortCards)}
                leadView={isLead} members={members} now={now} open={open} readOnly={!canEdit}
                rename={name => changeColumns(columns.map(item => item.id === column.id ? { ...item, name } : item))}
                remove={canEdit && !closed(column.id) && columns.filter(item => !closed(item.id)).length > 1 ? () => removeColumn(column) : undefined}
                add={() => create(column.id)} editing={editingColumn === column.id}
                beginEdit={() => setEditingColumn(column.id)} endEdit={() => setEditingColumn(undefined)} />)}
              {canEdit && <Button variant="outline" className="shrink-0" onClick={addColumn}><Plus className="mr-1 h-4 w-4" /> Nova coluna</Button>}
            </div>
            <DragOverlay>{active && <Card className="shadow-xl"><CardContents task={active} board={board} members={members} now={now} /></Card>}</DragOverlay>
          </DndContext>}
        </TabsContent>
      </Tabs>
    </div>
    {settings && <BoardSettings board={board} tasks={tasks} onClose={() => setSettings(false)} onSave={data.updateBoard} />}
    {teamOpen && <TeamSettings members={externalTeam} tasks={tasks} onSave={data.updateTeam} onClose={() => setTeamOpen(false)} />}
    {draft && <TaskEditor key={draft.id} initial={draft} series={tasks.find(task => task.id === draft.serieId)}
      fresh={!!edit?.newTask} board={board} members={members} me={me} readOnly={!canEdit}
      onClose={() => setEdit(undefined)} persist={persist} erase={data.erase} report={data.report} removeUnused={data.removeUnused}
      duplicate={task => { const copy = copyCard(task, board, me.name); setEdit({ id: copy.id, newTask: copy }); }} />}
    <Confirm value={confirmation} onClose={() => setConfirmation(null)} />
  </section>;
}
