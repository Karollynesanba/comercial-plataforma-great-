import { isActiveForCommercialActivities } from '@/lib/userMapping';
import { DEFAULT_BOARD, FINAL_IDS, ONB_CK, PRIOS } from './constants';

export type Column = { id: string; name: string };
export type Tab = Column & { cats: string[] };
export type Board = { tabs: Tab[]; cols: Column[]; onbCols: Column[] };
export type Member = { id?: string; email: string; name: string; commercial_role?: string | null; foto?: string };
export type Attachment = { id: string; name: string; tipo?: 'pdf' | 'csv'; size?: number; by?: string; at?: string };
export type ChecklistItem = { t: string; done: boolean; etapa?: string; resp?: string };
export type Comment = { by: string; text: string; at: string };
export type Task = {
  id: string;
  title: string;
  setor: string;
  status: string;
  ordem?: number;
  cat?: string;
  prio?: string;
  desc?: string;
  resps?: string[];
  resp?: string;
  prazo?: string;
  hora?: string;
  cliente?: string;
  link?: string;
  aguardando?: string;
  insta?: string;
  whats?: string;
  especialidade?: string;
  cidade?: string;
  origem?: string;
  pacote?: string;
  valor?: string;
  orcamento?: string;
  dataEntrada?: string;
  proxContato?: string;
  reuniaoData?: string;
  reuniaoHora?: string;
  reuniaoStatus?: string;
  motivoPerda?: string;
  linkProposta?: string;
  linkCrm?: string;
  checklist?: ChecklistItem[];
  comments?: Comment[];
  anexos?: Attachment[];
  repetirDias?: string[];
  serieId?: string;
  instancia?: string;
  visivelEm?: string;
  autoHoje?: string;
  doneAt?: string;
  etapaDesde?: string;
  createdAt?: string;
  createdBy?: string;
  updatedAt?: string;
};

export const lead = (task: Task) => task.setor === 'onb';
export const closed = (status: string) => FINAL_IDS.includes(status);
export const columnsKey = (sector: string) => sector === 'onb' ? 'onbCols' : 'cols';
export const responsible = (task: Task) =>
  [...new Set((task.resps ?? (task.resp ? [task.resp] : [])).map(email => email.toLowerCase()))];
export const pending = (task: Task) => (task.checklist ?? []).filter(item => !item.done && item.etapa !== 'perdido');

export function dateKey(date = new Date()) {
  const pad = (value: number) => String(value).padStart(2, '0');
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-');
}

export function shortDate(key: string) {
  const [year, month, day] = key.split('-');
  return [day, month, year === String(new Date().getFullYear()) ? '' : year?.slice(-2)].filter(Boolean).join('/');
}

export function daysIn(task: Task, now: Date) {
  return Math.floor((now.getTime() - Date.parse(task.etapaDesde ?? task.createdAt ?? now.toISOString())) / 86_400_000);
}

export function stale(task: Task, now: Date) {
  return lead(task) && !closed(task.status) && daysIn(task, now) >= 3;
}

export function dueState(task: Task, now: Date) {
  if (closed(task.status)) return '';
  const day = dateKey(now);
  const due = lead(task) ? task.proxContato : task.prazo;
  const time = now.toTimeString().slice(0, 5);
  if (due && due < day) return 'late';
  if (due === day) return !lead(task) && task.hora && task.hora < time ? 'late' : 'today';
  return stale(task, now) ? 'late' : '';
}

export function proposalValue(value?: string) {
  let number = String(value ?? '').replace(/[^\d,.-]/g, '');
  if (number.includes(',')) number = number.replace(/\./g, '').replace(',', '.');
  else if (/\.\d{3}$/.test(number)) number = number.replace(/\./g, '');
  return Number.parseFloat(number) || 0;
}

export const money = (value: number) => value.toLocaleString('pt-BR', {
  style: 'currency', currency: 'BRL', maximumFractionDigits: 0,
});

export const cardColumn = (task: Task, columns: Column[]) =>
  columns.some(column => column.id === task.status) ? task.status : columns[0].id;

export function sortCards(a: Task, b: Task) {
  const order = (task: Task) => Number.isFinite(task.ordem) ? task.ordem! : Infinity;
  const manual = order(a) - order(b);
  if (manual) return manual;
  if (closed(a.status) && closed(b.status)) return (b.doneAt ?? '').localeCompare(a.doneAt ?? '');
  if (lead(a)) return (a.etapaDesde ?? a.createdAt ?? '').localeCompare(b.etapaDesde ?? b.createdAt ?? '');
  const rank = (task: Task) => PRIOS.findIndex(priority => priority.id === task.prio);
  const due = (task: Task) => (task.prazo || '9999') + (task.hora || '99:99');
  return (rank(a) < 0 ? 2 : rank(a)) - (rank(b) < 0 ? 2 : rank(b)) || due(a).localeCompare(due(b));
}

export function moveCardInOrder(tasks: Task[], board: Board, id: string, status: string, beforeId?: string) {
  const task = tasks.find(item => item.id === id);
  if (!task || id === beforeId) return [];
  const columns = board[columnsKey(task.setor)];
  if (!columns.some(column => column.id === status)) return [];
  const others = tasks.filter(item => item.id !== id && lead(item) === lead(task) && cardColumn(item, columns) === status).sort(sortCards);
  const before = beforeId ? others.findIndex(item => item.id === beforeId) : -1;
  others.splice(before < 0 ? others.length : before, 0, task);
  return others.flatMap((item, index) => {
    const ordem = (index + 1) * 10;
    const changedColumn = item.id === id && item.status !== status;
    if (!changedColumn && item.ordem === ordem) return [];
    return [{ ...item, ...(changedColumn && statusPatch(item, status)), ordem }];
  });
}

export function normalizeBoard(input?: Partial<Board>): Board {
  const normalize = (key: 'cols' | 'onbCols') => {
    const defaults = DEFAULT_BOARD[key];
    const finals = defaults.filter(column => closed(column.id));
    const given = Array.isArray(input?.[key]) ? input[key] : defaults;
    const open = given.filter(column => column?.id && !closed(column.id));
    return [
      ...(open.length ? open : [defaults[0]]),
      ...finals.map(column => given.find(item => item?.id === column.id) ?? column),
    ].map(column => ({ ...column, name: column.name?.trim() || 'Sem nome' }));
  };
  const tabs = Array.isArray(input?.tabs) && input.tabs.length ? input.tabs : DEFAULT_BOARD.tabs;
  return {
    tabs: tabs.filter(tab => tab?.id && tab.id !== 'all').map(tab => ({
      ...tab, name: tab.name?.trim() || 'Aba', cats: Array.isArray(tab.cats) ? tab.cats : [],
    })),
    cols: normalize('cols'),
    onbCols: normalize('onbCols'),
  };
}

export function newCard(board: Board, sector: string, by: Member, status?: string): Task {
  const time = new Date();
  const columns = board[columnsKey(sector)];
  const isLead = sector === 'onb';
  return {
    id: crypto.randomUUID(),
    title: '',
    setor: sector,
    cat: board.tabs.find(tab => tab.id === sector)?.cats[0] ?? 'Outros',
    status: status && columns.some(column => column.id === status) && !closed(status) ? status : columns[0].id,
    prio: 'media',
    resps: isLead && by.email && isActiveForCommercialActivities(by.email) ? [by.email] : [],
    createdAt: time.toISOString(),
    createdBy: by.name,
    ...(isLead && {
      etapaDesde: time.toISOString(),
      dataEntrada: dateKey(time),
      checklist: Object.entries(ONB_CK).flatMap(([etapa, items]) => items.map(t => ({ t, etapa, done: false }))),
    }),
  };
}

export function statusPatch(task: Task, status: string): Partial<Task> {
  const now = new Date().toISOString();
  return {
    status,
    ordem: undefined,
    doneAt: closed(status) ? now : undefined,
    ...(lead(task) ? { etapaDesde: now } : { aguardando: status === 'waiting' ? task.aguardando : '' }),
  };
}

function newCardResponsibilities(task: Task) {
  const resps = responsible(task).filter(isActiveForCommercialActivities);
  return {
    resps,
    resp: resps[0],
    checklist: task.checklist?.map(item => ({
      ...item,
      done: false,
      resp: item.resp && isActiveForCommercialActivities(item.resp) ? item.resp : undefined,
    })),
  };
}

export function copyCard(task: Task, board: Board, by: string, suffix = ' (cópia)'): Task {
  const now = new Date().toISOString();
  return {
    ...task,
    id: crypto.randomUUID(),
    title: task.title + suffix,
    ordem: undefined,
    status: lead(task) || closed(task.status) ? board[columnsKey(task.setor)][0].id : task.status,
    ...newCardResponsibilities(task),
    comments: [],
    createdBy: by,
    createdAt: now,
    etapaDesde: lead(task) ? now : undefined,
    motivoPerda: undefined,
    doneAt: undefined,
    updatedAt: undefined,
    autoHoje: undefined,
    visivelEm: undefined,
    instancia: undefined,
    serieId: undefined,
  };
}

export function recurrence(tasks: Task[], board: Board, day: string) {
  const output: Task[] = [];
  const today = board.cols.find(column => column.id === 'today')?.id;
  for (const model of tasks) {
    if (lead(model) || model.serieId || !model.repetirDias?.length) continue;
    const occurrences = [model, ...tasks.filter(task => task.serieId === model.id)];
    const next = model.repetirDias.filter(date => date > day).sort()[0];
    const candidates = [model.repetirDias.includes(day) ? day : undefined,
      occurrences.every(task => closed(task.status)) ? next : undefined];
    for (const date of candidates) {
      if (!date || occurrences.some(task => {
        const created = new Date(task.createdAt ?? '');
        return (task.instancia || task.prazo || (Number.isNaN(+created) ? '' : dateKey(created))) === date;
      })) continue;
      output.push({
        ...model,
        id: model.id + '--' + date,
        serieId: model.id,
        instancia: date,
        prazo: date,
        status: date === day && today ? today : board.cols[0].id,
        repetirDias: undefined,
        ordem: undefined,
        updatedAt: undefined,
        doneAt: undefined,
        autoHoje: undefined,
        visivelEm: undefined,
        ...newCardResponsibilities(model),
        comments: [],
        createdAt: new Date().toISOString(),
        createdBy: 'Repetição automática',
      });
    }
  }
  return output;
}
