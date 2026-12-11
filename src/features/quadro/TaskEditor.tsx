import { useEffect, useId, useRef, useState } from 'react';
import type { ComponentProps } from 'react';
import { AlertTriangle, Clipboard, Download, Paperclip } from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { MemberAvatar } from './MemberAvatar';
import { getUserByEmail, isActiveForCommercialActivities, visibleCommercialName } from '@/lib/userMapping';
import { ChecklistAdd, DescriptionField } from './TaskFields';
import { cn } from '@/lib/utils';
import { AttachmentViewer } from './AttachmentViewer';
import { MOTIVOS, ORIGENS, PACOTES, PRIOS, WAIT_OPTS } from './constants';
import { columnsKey, lead, pending, responsible, statusPatch } from './model';
import type { Attachment, Board, Member, Task } from './model';
import { AddRow, Choice, Confirm, Field } from './QuadroFields';
import type { Confirmation } from './QuadroFields';
import { closingConfirmation } from './closingConfirmation';
import { downloadAttachment, kindOf, removeAttachments, uploadAttachment } from './quadroApi';
import { RecurrenceCalendar } from './RecurrenceCalendar';

type StringField = { [K in keyof Task]-?: NonNullable<Task[K]> extends string ? K : never }[keyof Task];
type Props = {
  initial: Task;
  series?: Task;
  fresh: boolean;
  board: Board;
  members: Member[];
  me: Member;
  error: string;
  onClose: () => void;
  persist: (task: Task, patch?: Partial<Task>) => Promise<boolean>;
  erase: (task: Task) => Promise<boolean>;
  duplicate: (task: Task, count: number) => Promise<boolean>;
  removeUnused: (ids: string[]) => Promise<void>;
  report: (error: unknown, message: string) => void;
};

export function TaskEditor({
  initial, series, fresh, board, members, me, error, onClose, persist, erase, duplicate, removeUnused, report,
}: Props) {
  const [draft, setDraft] = useState(initial);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [viewer, setViewer] = useState<Attachment>();
  const [copies, setCopies] = useState('1');
  const [uploading, setUploading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [saveLabel, setSaveLabel] = useState('Salvo automaticamente');
  const [uploadLabel, setUploadLabel] = useState('');
  const last = useRef(initial);
  const dirty = useRef<Partial<Task>>({});
  const timer = useRef<number>();
  const saveSequence = useRef(0);
  const staged = useRef(new Set<string>());
  const terminating = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const fileId = useId();
  const isLead = lead(draft);
  const cols = board[columnsKey(draft.setor)];
  const names = (email: string) => visibleCommercialName(members.find(member => member.email === email)?.name || email, email);
  const memberRole = (email: string) => {
    const mapping = getUserByEmail(email);
    if (mapping?.role === 'SDR' && mapping.vendedorKey) return 'SDR e Closer';
    return members.find(member => member.email === email)?.commercial_role;
  };
  const sectors = board.tabs.filter(tab => tab.id !== 'onb');
  const categories = sectors.find(tab => tab.id === draft.setor)?.cats ?? [];
  const selected = responsible(draft);
  const assignable = members.map(member => member.email).filter(email => Boolean(names(email)));
  const visibleSelected = selected.filter(email => Boolean(names(email)));
  const people = [...new Set([...assignable, ...visibleSelected])];
  const checklist = draft.checklist ?? [];
  const comments = draft.comments ?? [];
  const attachments = draft.anexos ?? [];
  const dateLabel = (value: string) => value.split('-').reverse().join('/');

  useEffect(() => {
    last.current = { ...initial, ...dirty.current };
    setDraft(last.current);
  }, [initial]);

  async function flush() {
    window.clearTimeout(timer.current);
    const edits = dirty.current;
    if (fresh || !Object.keys(edits).length) return true;
    const task = last.current;
    dirty.current = {};
    const sequence = ++saveSequence.current;
    const saved = await persist(task, edits);
    if (!saved && sequence === saveSequence.current) dirty.current = { ...edits, ...dirty.current };
    if (sequence === saveSequence.current && !Object.keys(dirty.current).length) setSaveLabel('Salvo');
    else if (!saved) setSaveLabel('Falha ao salvar');
    if (saved && edits.anexos) edits.anexos.forEach(file => staged.current.delete(file.id));
    return saved;
  }

  const flushOnUnmount = useRef(flush);
  useEffect(() => { flushOnUnmount.current = flush; });
  useEffect(() => () => {
    if (!terminating.current) void flushOnUnmount.current();
  }, []);

  function patch(value: Partial<Task>, delay = true) {
    last.current = { ...last.current, ...value };
    setDraft(last.current);
    if (fresh) return;
    dirty.current = { ...dirty.current, ...value };
    setSaveLabel('Salvando…');
    window.clearTimeout(timer.current);
    if (delay) timer.current = window.setTimeout(() => { void flush(); }, 600);
  }

  async function discard() {
    if (uploading || committing) return;
    if (!fresh && !await flush()) return;
    terminating.current = true;
    window.clearTimeout(timer.current);
    if (fresh && staged.current.size) {
      try {
        await removeAttachments([...staged.current]);
      } catch (error) { report(error, 'Falha ao remover anexos do rascunho.'); }
    }
    onClose();
  }

  async function create() {
    if (committing || uploading) return;
    const task = { ...last.current, title: last.current.title.trim() };
    if (!task.title) { titleInput.current?.focus(); return; }
    setCommitting(true);
    if (await persist(task)) {
      staged.current.clear();
      terminating.current = true;
      onClose();
    }
    setCommitting(false);
  }

  const selectStatus = (status: string) => {
    const task = last.current;
    if (status === task.status) return;
    const apply = () => patch(statusPatch(task, status));
    if (isLead && status === 'entregue' && pending(task).length) {
      setConfirmation(closingConfirmation(task, board, apply, () => {
        window.requestAnimationFrame(() => window.document.getElementById(fileId + '-check')?.scrollIntoView({ block: 'center' }));
      }));
    } else apply();
  };

  const input = (key: StringField, label: string, props?: ComponentProps<typeof Input>) => (
    <Field label={label}><Input value={draft[key] ?? ''} onChange={event => patch({ [key]: event.target.value })} {...props} /></Field>
  );
  const choice = (key: StringField, label: string, options: ComponentProps<typeof Choice>['options'], placeholder?: string) => (
    <Field label={label}><Choice label={label} value={draft[key] ?? ''} options={options} placeholder={placeholder}
      onChange={value => patch({ [key]: value })} /></Field>
  );
  const linkInput = (key: 'link' | 'linkProposta' | 'linkCrm', label: string, placeholder: string, wide?: boolean) => (
    <div className={wide ? 'sm:col-span-2' : ''}>
      <Field label={label}><Input value={draft[key] ?? ''} placeholder={placeholder} onChange={event => patch({ [key]: event.target.value })} /></Field>
      {/^https?:\/\//i.test(draft[key] ?? '') && <a className="mt-1 inline-block text-sm text-primary underline" href={draft[key]} target="_blank" rel="noopener noreferrer">Abrir link</a>}
    </div>
  );
  const timeInput = (date: 'prazo' | 'reuniaoData', hour: 'hora' | 'reuniaoHora', label: string) => (
    <div className="grid gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(6rem,auto)] gap-2">
        <Input aria-label={label + ' — data'} type="date" value={draft[date] ?? ''} onChange={event => patch({ [date]: event.target.value })} />
        <Input aria-label={label + ' — horário'} type="time" value={draft[hour] ?? ''} onChange={event => patch({ [hour]: event.target.value })} />
      </div>
    </div>
  );

  async function copyNotice() {
    const task = last.current;
    const first = selected.length === 1 ? names(selected[0]).split(' ')[0] || 'pessoal' : 'pessoal';
    const status = cols.find(column => column.id === task.status)?.name;
    const sector = board.tabs.find(tab => tab.id === task.setor)?.name;
    const priority = PRIOS.find(item => item.id === task.prio)?.label ?? 'Média';
    const detail = isLead ? [
      'Lead: ' + (task.title || '(sem nome)'), task.insta && 'Instagram: ' + task.insta,
      task.whats && 'WhatsApp: ' + task.whats, task.origem && 'Origem: ' + task.origem,
      task.pacote && 'Pacote: ' + task.pacote, task.proxContato && 'Próximo follow-up: ' + dateLabel(task.proxContato),
      'Etapa: ' + status,
    ] : [
      'Tarefa: ' + (task.title || '(sem título)'), 'Setor: ' + sector + ' · ' + task.cat,
      task.cliente && 'Lead / cliente: ' + task.cliente, 'Prioridade: ' + priority,
      task.prazo && 'Prazo: ' + dateLabel(task.prazo) + (task.hora ? ' às ' + task.hora : ''), 'Coluna: ' + status,
    ];
    const greeting = 'Olá, ' + first + '! Você foi marcado(a) em ' + (isLead ? 'um lead' : 'uma tarefa') + ' do quadro comercial da GREAT.';
    try {
      await navigator.clipboard.writeText(greeting + '\n\n' + detail.filter(Boolean).join('\n') + '\n\nAbra o quadro para ver os detalhes.');
      toast.success('Aviso copiado');
    } catch {
      toast.error('Não foi possível copiar');
    }
  }

  async function upload(files: File[]) {
    if (!files.length) return;
    setUploading(true);
    for (const file of files) {
      setUploadLabel('Enviando ' + file.name + '…');
      try {
        const attachment = await uploadAttachment(file, last.current.id, me.name);
        staged.current.add(attachment.id);
        patch({ anexos: [...(last.current.anexos ?? []), attachment] });
        setUploadLabel(fresh ? 'Anexado. Salve o card para concluir.' : 'Anexado.');
      } catch (error) {
        setUploadLabel('Não foi possível anexar ' + file.name + '.');
        report(error, 'Não foi possível anexar.');
      }
    }
    setUploading(false);
  }

  async function removeFile(file: Attachment) {
    const before = last.current.anexos ?? [];
    patch({ anexos: before.filter(item => item.id !== file.id) }, false);
    if (!fresh && !await flush()) {
      patch({ anexos: before });
      return;
    }
    try {
      if (fresh && !staged.current.has(file.id)) return;
      if (fresh) await removeAttachments([file.id]);
      else await removeUnused([file.id]);
      staged.current.delete(file.id);
    } catch (error) { report(error, 'Falha ao remover anexo.'); }
  }

  const groups = isLead ? [...new Set([...cols.map(column => column.id), ...checklist.map(item => item.etapa ?? '')])] : [''];
  const bodyTitle = isLead ? fresh ? 'Novo lead' : 'Lead'
    : fresh ? /\(cópia\)$/.test(draft.title) ? 'Cópia da tarefa' : 'Nova tarefa' : 'Tarefa';
  const priority = PRIOS.map(item => ({ id: item.id, name: item.label }));

  return <>
    <Dialog open onOpenChange={open => { if (!open) void discard(); }}>
      <DialogContent className="block max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto sm:max-w-3xl">
        <DialogHeader className="mb-5 text-left">
          <DialogTitle>{bodyTitle}</DialogTitle>
          <DialogDescription>{fresh ? 'Criado por ' + me.name : saveLabel}</DialogDescription>
        </DialogHeader>
        {error && <Alert className="mb-4" variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Aviso</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>}
        <fieldset disabled={committing} className="grid min-w-0 gap-4 sm:grid-cols-2">
          <Field label={isLead ? 'Nome do Dr.(a)' : 'Título'} wide>
            <Input ref={titleInput} required value={draft.title}
              placeholder={isLead ? 'Nome do Dr.(a). Ex.: Dra. Joana Kim' : 'Ex.: Follow-up das propostas enviadas na semana'}
              onChange={event => patch({ title: event.target.value })} />
          </Field>
          {isLead ? input('insta', '@ do Instagram', { placeholder: '@dra.exemplo' }) : <>
            <Field label="Setor"><Choice label="Setor" options={sectors} value={draft.setor}
              onChange={value => patch({ setor: value, cat: sectors.find(tab => tab.id === value)?.cats[0] ?? 'Outros' })} /></Field>
            {choice('cat', 'Categoria', [...new Set([...categories, draft.cat || 'Outros'])])}
            <RecurrenceCalendar
              days={series?.repetirDias ?? draft.repetirDias ?? []} instance={draft.instancia}
              onChange={days => {
                if (series) void persist(series, { repetirDias: days });
                else patch({ repetirDias: days, ...(draft.serieId && { serieId: undefined, instancia: undefined }) });
              }}
            />
          </>}
          <Field label={isLead ? 'Etapa do funil' : 'Coluna'}>
            <Choice label={isLead ? 'Etapa do funil' : 'Coluna'} value={cols.some(col => col.id === draft.status) ? draft.status : cols[0].id}
              options={cols} onChange={selectStatus} />
          </Field>
          {isLead ? <>
            {draft.status === 'perdido' && choice('motivoPerda', 'Motivo da perda', MOTIVOS, 'Selecione')}
            {input('whats', 'WhatsApp', { type: 'tel', placeholder: '(83) 99999-9999' })}
            {choice('origem', 'Origem do lead', ORIGENS, 'Selecione')}
            {input('especialidade', 'Especialidade', { placeholder: 'Ex.: Dermatologia, Harmonização' })}
            {input('cidade', 'Cidade', { placeholder: 'Ex.: João Pessoa-PB' })}
            {choice('pacote', 'Pacote de interesse', Object.keys(PACOTES), 'Selecione o pacote')}
          </> : null}
          {choice('prio', 'Prioridade', priority)}
          {!isLead && timeInput('prazo', 'hora', 'Prazo (data e horário)')}
          <div className="sm:col-span-2" role="group" aria-label={isLead ? 'Closer / responsáveis' : 'Responsáveis'}>
            <p className="mb-1.5 text-sm font-medium">{isLead ? 'Closer / responsáveis' : 'Responsáveis'}</p>
            <div className="flex flex-wrap gap-2">{people.map(email => <Button key={email} size="sm"
              variant={selected.includes(email) ? 'default' : 'outline'} aria-pressed={selected.includes(email)}
              disabled={!isActiveForCommercialActivities(email)}
              title={[email, memberRole(email)].filter(Boolean).join(' · ')}
              onClick={() => patch({ resps: selected.includes(email) ? selected.filter(item => item !== email) : [...selected, email] })}>
              <MemberAvatar name={names(email)} photo={members.find(member => member.email === email)?.foto} />
              {names(email)}
            </Button>)}</div>
            {!people.length && <p className="text-sm text-muted-foreground">Nenhum responsável disponível.</p>}
          </div>
          {visibleSelected.length > 0 && <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted p-2 text-sm sm:col-span-2">
            <span>{visibleSelected.length === 1 ? 'Responsável: ' : 'Responsáveis: '}<strong>{visibleSelected.map(names).join(', ')}</strong></span>
            <Button variant="outline" size="sm" onClick={() => void copyNotice()}><Clipboard className="mr-2 h-4 w-4" />Copiar aviso</Button>
          </div>}
          {isLead ? <>
            {input('valor', 'Valor da proposta (mensal)', { inputMode: 'decimal', placeholder: 'Ex.: R$ 2.500' })}
            {input('orcamento', 'Investimento em tráfego da Dra.', { placeholder: 'Ex.: R$ 3.000/mês' })}
            {input('dataEntrada', 'Data de entrada do lead', { type: 'date' })}
            {input('proxContato', 'Próximo follow-up', { type: 'date' })}
            {timeInput('reuniaoData', 'reuniaoHora', 'Reunião de diagnóstico (data e horário)')}
            {choice('reuniaoStatus', 'Status da reunião', ['Marcada', 'Realizada', 'No-show', 'Remarcada'], 'Selecione')}
            {linkInput('linkProposta', 'Proposta', 'Link da proposta')}
            {linkInput('linkCrm', 'Planilha / CRM', 'Link da planilha / CRM')}
          </> : <>
            {input('cliente', 'Lead / cliente (doutora)', { placeholder: 'Nome do Dr.(a)' })}
            {draft.status === 'waiting' && choice('aguardando', 'Aguardando quem?', WAIT_OPTS.filter(Boolean), 'Selecione')}
            {linkInput('link', 'Link do documento', 'Link da proposta, planilha, CRM ou Drive', true)}
          </>}
          <DescriptionField label={isLead ? 'Observações' : 'Descrição'} title={draft.title} value={draft.desc ?? ''}
            onChange={desc => patch({ desc })}
            placeholder={isLead ? 'Dores, objeções, contexto da conversa, observações' : 'O que precisa ser feito, contexto, observações'} />
          <section id={fileId + '-check'} className="space-y-2 border-t pt-3 sm:col-span-2">
            <h3 className="font-semibold">{isLead ? 'Checklist do funil' : 'Checklist'}</h3>
            {groups.map(group => {
              const rows = checklist.map((item, index) => ({ item, index })).filter(({ item }) => !isLead || (item.etapa ?? '') === group);
              return rows.length > 0 && <div key={group} className="space-y-1">
                {isLead && <p className={cn('text-xs font-semibold uppercase text-muted-foreground', group === draft.status && 'text-primary')}>
                  {cols.find(column => column.id === group)?.name ?? 'Outros'} · {rows.filter(({ item }) => item.done).length}/{rows.length}
                  {group === draft.status && ' · etapa atual'}
                </p>}
                {rows.map(({ item, index }) => <div key={index} className="flex flex-wrap items-center justify-between gap-2">
                  <label className={cn('flex min-w-28 flex-1 items-center gap-2 break-words text-sm', item.done && 'text-muted-foreground line-through')}>
                    <Checkbox checked={item.done} onCheckedChange={checked => patch({
                      checklist: checklist.map((entry, key) => key === index ? { ...entry, done: checked === true } : entry),
                    })} />{item.t}
                  </label>
                  {item.resp && names(item.resp) && <MemberAvatar name={names(item.resp)} photo={members.find(member => member.email === item.resp)?.foto} />}
                  <Choice label={'Responsável pelo item ' + item.t} placeholder="Responsável" value={item.resp ?? ''}
                    className="h-8 max-w-[10rem] px-2 text-xs"
                    options={[...new Set([...people.filter(isActiveForCommercialActivities), ...(item.resp && names(item.resp) ? [item.resp] : [])])]
                      .map(email => ({ id: email, name: names(email), disabled: !isActiveForCommercialActivities(email) }))}
                    onChange={resp => patch({ checklist: checklist.map((entry, key) => key === index
                      ? { ...entry, resp: resp || undefined } : entry) })} />
                  <Button variant="ghost" size="sm" aria-label={'Remover item ' + item.t}
                    onClick={() => patch({ checklist: checklist.filter((_, key) => key !== index) })}>Remover</Button>
                </div>)}
              </div>;
            })}
            {!checklist.length && <p className="text-sm text-muted-foreground">Quebre a tarefa em etapas. Ex.: montar proposta → revisar valores → enviar no WhatsApp.</p>}
            <ChecklistAdd label={isLead ? 'Novo item na etapa atual' : 'Nova etapa'}
              onAdd={lines => patch({ checklist: [...(last.current.checklist ?? []),
                ...lines.map(t => ({ t, done: false, ...(isLead && { etapa: last.current.status }) }))] })} />
          </section>
        </fieldset>
        <section className="my-4 space-y-2 border-t pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">{isLead ? 'Anexos (proposta, contrato)' : 'Anexos (PDF e CSV)'}</h3>
            <Button variant="outline" size="sm" disabled={uploading || committing} onClick={() => fileInput.current?.click()}>
              <Paperclip className="mr-2 h-4 w-4" /> Anexar PDF ou CSV
            </Button>
            <input id={fileId} ref={fileInput} type="file" accept=".pdf,.csv,application/pdf,text/csv" multiple hidden onChange={event => {
              const files = Array.from(event.target.files ?? []);
              event.target.value = '';
              void upload(files);
            }} />
          </div>
          {!attachments.length && <p className="text-sm text-muted-foreground">Nenhum arquivo anexado.</p>}
          {attachments.map(file => <div key={file.id} className="flex flex-wrap items-center gap-2 rounded-md border p-2">
            <Badge variant="secondary">{kindOf(file).toUpperCase()}</Badge>
            <div className="min-w-28 flex-1">
              <button type="button" onClick={() => setViewer(file)} className="break-all text-left text-sm font-semibold hover:underline">{file.name}</button>
              <p className="text-xs text-muted-foreground">
                {[file.size && (file.size >= 1048576 ? (file.size / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' MB' : Math.max(1, Math.round(file.size / 1024)) + ' KB'),
                  visibleCommercialName(file.by), file.at && new Date(file.at).toLocaleDateString('pt-BR')].filter(Boolean).join(' · ')}
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={() => setViewer(file)}>Abrir</Button>
            <Button size="sm" variant="outline" onClick={() => void downloadAttachment(file).catch(error => report(error, 'Falha ao baixar.'))}>
              <Download className="mr-1 h-4 w-4" /> Baixar
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirmation({
              title: 'Remover anexo?', description: file.name, label: 'Confirmar remoção', confirm: () => { void removeFile(file); },
            })}>Remover</Button>
          </div>)}
          {uploadLabel && <p role="status" className="text-sm text-muted-foreground">{uploadLabel}</p>}
        </section>
        <section className="my-4 space-y-2 border-t pt-3">
          <h3 className="font-semibold">Comentários</h3>
          <AddRow placeholder="Escreva um comentário e pressione Enter" action="Comentar"
            onAdd={text => patch({ comments: [...comments, { text, by: me.name, at: new Date().toISOString() }] })} />
          {!comments.length && <p className="text-sm text-muted-foreground">Nenhum comentário.</p>}
          {comments.slice().reverse().map((comment, index) => <div key={index} className="border-l-2 pl-3 text-sm">
            <p className="text-xs text-muted-foreground"><strong>{visibleCommercialName(comment.by)}</strong> · {new Date(comment.at).toLocaleString('pt-BR')}</p>
            <p className="whitespace-pre-wrap break-words">{comment.text}</p>
          </div>)}
        </section>
        <DialogFooter className="gap-2 border-t pt-3 sm:justify-between sm:space-x-0">
          <div className="flex flex-wrap gap-2">
            {!fresh && <>
              <form className="flex items-center gap-1.5" onSubmit={async event => {
                event.preventDefault();
                if (uploading || committing) return;
                setCommitting(true);
                const count = Math.max(1, Math.min(50, Number.parseInt(copies, 10) || 1));
                try {
                  if (await flush() && await duplicate(last.current, count)) terminating.current = true;
                } finally {
                  setCommitting(false);
                }
              }}>
                <Input type="number" min={1} max={50} value={copies} onChange={event => setCopies(event.target.value)}
                  disabled={uploading || committing} aria-label="Quantidade de cópias" className="w-16 px-2" />
                <Button type="submit" variant="outline" disabled={uploading || committing}>Duplicar</Button>
              </form>
              <Button variant="outline" className="text-destructive" disabled={uploading || committing} onClick={() => setConfirmation({
                title: isLead ? 'Excluir lead?' : 'Excluir tarefa?',
                description: last.current.title, label: 'Confirmar exclusão',
                confirm: async () => {
                  window.clearTimeout(timer.current);
                  setCommitting(true);
                  if (await erase(last.current)) { terminating.current = true; onClose(); }
                  setCommitting(false);
                },
              })}>{isLead ? 'Excluir lead' : 'Excluir tarefa'}</Button>
            </>}
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant={fresh ? 'outline' : 'default'} disabled={uploading || committing} onClick={() => void discard()}>
              {fresh ? 'Cancelar' : 'Fechar'}
            </Button>
            {fresh && <Button disabled={uploading || committing} onClick={() => void create()}>{isLead ? 'Criar lead' : 'Criar tarefa'}</Button>}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <Confirm value={confirmation} onClose={() => setConfirmation(null)} />
    {viewer && <AttachmentViewer key={viewer.id} file={viewer} onClose={() => setViewer(undefined)} onError={report} />}
  </>;
}
