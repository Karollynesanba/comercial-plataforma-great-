import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_BOARD } from './constants';
import { dateKey, moveCardInOrder, recurrence, statusPatch } from './model';
import type { Board, Member, Task } from './model';
import {
  deleteTask, errorMessage, loadConfig, loadMembers,
  loadTasks, removeAttachments, saveConfig, savePhoto, saveTask, saveTasks, subscribeBoard,
} from './quadroApi';

export function useQuadro(userId?: string) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [board, setBoard] = useState<Board>(DEFAULT_BOARD);
  const [team, setTeam] = useState<Member[]>([]);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [profiles, setProfiles] = useState<Member[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [connection, setConnection] = useState('Conectando…');
  const [now, setNow] = useState(() => new Date());
  const [saving, setSaving] = useState(0);
  const current = useRef(tasks);
  const writes = useRef(0);
  const revision = useRef(0);
  const requestRefresh = useRef<() => void>(() => undefined);
  const automatic = useRef(false);

  const report = useCallback((cause: unknown, message: string) => {
    setError(message + ' ' + errorMessage(cause));
  }, []);

  const setCards = useCallback((update: (cards: Task[]) => Task[]) => {
    current.current = update(current.current);
    setTasks(current.current);
  }, []);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    let pending = false;
    let running = false;
    let timer: number | undefined;
    const refresh = () => {
      pending = true;
      if (running || writes.current) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(async () => {
        if (!active || !pending || writes.current) return;
        running = true;
        pending = false;
        const version = revision.current;
        try {
          const [cards, config] = await Promise.all([loadTasks(), loadConfig()]);
          if (!active) return;
          if (revision.current !== version || writes.current) { pending = true; return; }
          setCards(() => cards);
          setBoard(config.board);
          setTeam(config.team);
          setPhotos(config.photos);
          setReady(true);
          setConnection('Sincronizado · ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
        } catch {
          if (active) setConnection('Falha na sincronização.');
        } finally {
          running = false;
          if (active && pending) refresh();
        }
      }, 80);
    };
    requestRefresh.current = refresh;
    const stop = subscribeBoard(refresh, status => {
      if (!active) return;
      if (status === 'SUBSCRIBED') refresh();
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setConnection('Tempo real indisponível');
    });
    refresh();
    void loadMembers().then(data => { if (active) setProfiles(data); })
      .catch(cause => { if (active) console.warn('Não foi possível carregar os responsáveis do quadro.', cause); });
    const clock = window.setInterval(() => {
      setNow(new Date());
      refresh();
    }, 60_000);
    window.addEventListener('focus', refresh);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.clearInterval(clock);
      window.removeEventListener('focus', refresh);
      stop();
    };
  }, [setCards, userId]);

  const write = useCallback(async (action: () => Promise<void>, message: string, quiet = false) => {
    if (!userId) return false;
    writes.current++;
    revision.current++;
    if (!quiet) setError('');
    if (!quiet) setSaving(value => value + 1);
    try {
      await action();
      return true;
    } catch (cause) {
      report(cause, message);
      return false;
    } finally {
      writes.current--;
      if (!quiet) setSaving(value => value - 1);
      requestRefresh.current();
    }
  }, [report, userId]);

  const persist = useCallback((input: Task, patch?: Partial<Task>) => {
    const latest = current.current.find(card => card.id === input.id);
    if (patch && !latest) return Promise.resolve(false);
    const task = { ...(patch ? { ...latest, ...patch } as Task : input), updatedAt: new Date().toISOString() };
    return write(async () => {
      setCards(cards => cards.some(card => card.id === task.id)
        ? cards.map(card => card.id === task.id ? task : card)
        : [...cards, task]);
      await saveTask(task);
    }, 'Falha ao salvar.');
  }, [setCards, write]);

  const persistBatch = (items: Task[], failure: string) => {
    if (!items.length) return Promise.resolve(true);
    const updatedAt = new Date().toISOString();
    const batch = items.map(item => ({ ...item, updatedAt }));
    return write(async () => {
      const changes = new Map(batch.map(item => [item.id, item]));
      setCards(cards => [...cards.map(item => {
        const changed = changes.get(item.id);
        changes.delete(item.id);
        return changed ?? item;
      }), ...changes.values()]);
      await saveTasks(batch);
    }, failure);
  };

  const move = (id: string, status: string, beforeId?: string) =>
    persistBatch(moveCardInOrder(current.current, board, id, status, beforeId), 'Falha ao mover o card.');

  const updatePhoto = (email: string, photo?: string) => write(async () => {
    await savePhoto(email, photo);
    setPhotos(previous => {
      const next = { ...previous };
      if (photo) next[email] = photo;
      else delete next[email];
      return next;
    });
  }, 'Falha ao salvar a foto.');

  const removeUnused = useCallback(async (ids: string[]) => {
    if (!ids.length) return;
    const stillUsed = new Set((await loadTasks()).flatMap(task => task.anexos?.map(item => item.id) ?? []));
    await removeAttachments(ids.filter(id => !stillUsed.has(id)));
  }, []);

  const erase = useCallback((task: Task) => {
    return write(async () => {
      await deleteTask(task.id);
      setCards(cards => cards.filter(card => card.id !== task.id));
      try {
        await removeUnused((task.anexos ?? []).map(item => item.id));
      } catch (cause) {
        report(cause, 'O card foi excluído, mas houve uma falha ao remover os anexos.');
      }
    }, 'Falha ao excluir.');
  }, [removeUnused, report, setCards, write]);

  const updateBoard = (value: Board) => write(async () => {
    const blocked = current.current.find(task => !value.tabs.some(tab => tab.id === task.setor));
    if (blocked) {
      const name = board.tabs.find(tab => tab.id === blocked.setor)?.name ?? blocked.setor;
      throw new Error('A aba “' + name + '” ainda tem cards. Mova ou exclua antes de remover a aba.');
    }
    const moved = current.current.flatMap(task => {
      const cols = task.setor === 'onb' ? value.onbCols : value.cols;
      return cols.some(column => column.id === task.status) ? []
        : [{ ...task, ...statusPatch(task, cols[0].id), updatedAt: new Date().toISOString() }];
    });
    await saveConfig('board', value);
    setBoard(value);
    const results = await Promise.allSettled(moved.map(task => saveTask(task)));
    const failure = results.find(result => result.status === 'rejected');
    if (failure?.status === 'rejected') throw failure.reason;
  }, 'Falha ao salvar o quadro.');

  const updateTeam = (members: Member[]) => write(async () => {
    await saveConfig('team', { members });
    setTeam(members);
  }, 'Falha ao salvar a equipe.');

  useEffect(() => {
    if (!userId || !ready || saving || writes.current || automatic.current) return;
    const day = dateKey(now);
    const autoToday = board.cols.some(column => column.id === 'today') && board.cols.some(column => column.id === 'todo')
      ? tasks.filter(task => task.setor !== 'onb' && task.status === 'todo' && task.prazo === day && task.autoHoje !== day)
      : [];
    const occurrences = recurrence(tasks, board, day);
    if (!autoToday.length && !occurrences.length) return;
    automatic.current = true;
    void write(async () => {
      const results = await Promise.allSettled([
        ...autoToday.map(task => saveTask({ ...task, status: 'today', ordem: undefined, autoHoje: day, updatedAt: now.toISOString() })),
        ...occurrences.map(task => saveTask(task, true)),
      ]);
      const failure = results.find(result => result.status === 'rejected');
      if (failure?.status === 'rejected') throw failure.reason;
    }, 'Falha ao gerar tarefas recorrentes.', true).then(ok => {
      if (ok) automatic.current = false;
      else window.setTimeout(() => { automatic.current = false; }, 60_000);
    });
  }, [board, now, ready, saving, tasks, userId, write]);

  return {
    tasks, board, team, photos, profiles, ready, error, connection, now, saving, setError, report, persist, erase,
    updateBoard, updateTeam, updatePhoto, move, persistBatch, removeUnused, refresh: () => requestRefresh.current(),
  };
}
