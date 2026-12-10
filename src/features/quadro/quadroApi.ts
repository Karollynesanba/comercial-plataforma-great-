import { visibleCommercialName } from '@/lib/userMapping';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import type { Attachment, Board, Member, Task } from './model';
import { normalizeBoard, responsible } from './model';

// The Quadro tables are managed independently of the generated platform types.
const quadro = supabase as SupabaseClient;
const storage = supabase.storage.from('quadro-anexos');
const queue = new Map<string, Promise<unknown>>();

interface TaskRow {
  id: string;
  data: Omit<Task, 'id'>;
}
const PHOTO_KEY = 'team_photo:';

interface ConfigRow {
  chave: string;
  valor: Board | { members: Member[] } | { photo: string };
}

export function errorMessage(error: unknown) {
  return (error as { message?: string } | null)?.message || 'Tente novamente.';
}

function enqueue<T>(keys: string | string[], operation: () => Promise<T>) {
  const pendingKeys = typeof keys === 'string' ? [keys] : keys;
  const pending = pendingKeys.flatMap(key => queue.get(key) ?? []);
  const promise = Promise.allSettled(pending).then(operation);
  pendingKeys.forEach(key => queue.set(key, promise));
  const release = () => {
    pendingKeys.forEach(key => { if (queue.get(key) === promise) queue.delete(key); });
  };
  void promise.then(release, release);
  return promise;
}

export async function loadTasks() {
  const tasks: Task[] = [];
  const size = 500;
  for (let offset = 0; ; offset += size) {
    const { data, error } = await quadro.from('quadro_tarefas').select('id,data')
      .order('id').range(offset, offset + size - 1).returns<TaskRow[]>();
    if (error) throw error;
    tasks.push(...data.flatMap(row => row.data?.setor ? [{ ...row.data, id: row.id }] : []));
    if (data.length < size) return tasks;
  }
}

export async function loadConfig() {
  const { data, error } = await quadro.from('quadro_config').select('chave,valor').returns<ConfigRow[]>();
  if (error) throw error;
  return {
    photos: Object.fromEntries(data.flatMap(row => {
      const photo = (row.valor as { photo?: string } | null)?.photo;
      return row.chave.startsWith(PHOTO_KEY) && typeof photo === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(photo)
        ? [[row.chave.slice(PHOTO_KEY.length), photo]] : [];
    })),
    board: normalizeBoard(data.find(row => row.chave === 'board')?.valor as Board | undefined),
    team: ((data.find(row => row.chave === 'team')?.valor as { members?: Member[] } | undefined)?.members ?? [])
      .filter(member => member.email && member.name).map(member => ({ ...member, email: member.email.toLowerCase() })),
  };
}

export async function loadMembers(): Promise<Member[]> {
  const { data, error } = await supabase.from('profiles').select('id,full_name,email,commercial_role')
    .eq('is_active', true).order('full_name');
  if (error) throw error;
  return data.filter(profile => profile.email && visibleCommercialName(profile.full_name || profile.email, profile.email)).map(profile => ({
    id: profile.id, email: profile.email.trim().toLowerCase(), name: profile.full_name || profile.email, commercial_role: profile.commercial_role,
  }));
}

export function subscribeBoard(onChange: () => void, onStatus: (status: string) => void) {
  const channel = supabase.channel('quadro-comercial-' + crypto.randomUUID())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'quadro_tarefas' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'quadro_config' }, onChange)
    .subscribe(onStatus);
  return () => { void supabase.removeChannel(channel); };
}

function taskRow(task: Task) {
  const { id, ...data } = task;
  data.resps = responsible(task);
  data.resp = data.resps[0] ?? '';
  return { id, data };
}

export function saveTask(task: Task, ignoreDuplicates = false) {
  return enqueue('task:' + task.id, async () => {
    const { error } = await quadro.from('quadro_tarefas').upsert(taskRow(task), { onConflict: 'id', ignoreDuplicates });
    if (error) throw error;
  });
}

export function saveTasks(tasks: Task[]) {
  return enqueue(tasks.map(task => 'task:' + task.id), async () => {
    const { error } = await quadro.from('quadro_tarefas').upsert(tasks.map(taskRow), { onConflict: 'id' });
    if (error) throw error;
  });
}

export function savePhoto(email: string, photo?: string) {
  const chave = PHOTO_KEY + email;
  return enqueue('config:' + chave, async () => {
    const result = photo
      ? await quadro.from('quadro_config').upsert({ chave, valor: { photo } }, { onConflict: 'chave' })
      : await quadro.from('quadro_config').delete().eq('chave', chave);
    if (result.error) throw result.error;
  });
}

export function deleteTask(id: string) {
  return enqueue('task:' + id, async () => {
    const { data, error } = await quadro.from('quadro_tarefas').delete().eq('id', id).select('id');
    if (error) throw error;
    if (!data.length) {
      const { data: existing, error: readError } = await quadro.from('quadro_tarefas').select('id').eq('id', id);
      if (readError) throw readError;
      if (existing.length) throw new Error('O Supabase recusou a exclusão do card.');
    }
  });
}

export function saveConfig(key: 'board' | 'team', value: Board | { members: Member[] }) {
  return enqueue('config:' + key, async () => {
    const { error } = await quadro.from('quadro_config').upsert({ chave: key, valor: value }, { onConflict: 'chave' });
    if (error) throw error;
  });
}

export function kindOf(attachment: Attachment) {
  return attachment.tipo ?? (/\.csv$/i.test(attachment.name) ? 'csv' : 'pdf');
}

export function decodeText(bytes: ArrayBuffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

export async function uploadAttachment(file: File, taskId: string, name: string): Promise<Attachment> {
  const kind = /\.pdf$/i.test(file.name) || file.type === 'application/pdf' ? 'pdf'
    : /\.csv$/i.test(file.name) || file.type === 'text/csv' ? 'csv' : null;
  if (!kind) throw new Error('“' + file.name + '” não é PDF nem CSV.');
  if (file.size > 20 * 1024 * 1024) throw new Error('“' + file.name + '” passa de 20 MB, o limite por arquivo.');
  const id = taskId + '/' + crypto.randomUUID() + '.' + kind;
  const contentType = kind === 'pdf' ? 'application/pdf' : 'text/csv';
  const content = kind === 'csv' ? new Blob([decodeText(await file.arrayBuffer())], { type: contentType }) : file;
  if (content.size > 20 * 1024 * 1024) throw new Error('“' + file.name + '” passa de 20 MB em UTF-8.');
  const { error } = await storage.upload(id, content, { contentType });
  if (error) throw error;
  return { id, name: file.name, tipo: kind, size: content.size, by: name, at: new Date().toISOString() };
}

export async function attachmentUrl(attachment: Attachment, download = false) {
  const { data, error } = await storage.createSignedUrl(
    attachment.id, 300, download ? { download: attachment.name } : undefined,
  );
  if (error) throw error;
  return data.signedUrl;
}

export async function removeAttachments(ids: string[]) {
  if (!ids.length) return;
  const { error } = await storage.remove(ids);
  if (error) throw error;
}

export async function downloadAttachment(file: Attachment) {
  const link = document.createElement('a');
  link.href = await attachmentUrl(file, true);
  link.rel = 'noopener';
  link.click();
}
