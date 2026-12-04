import { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { Attachment } from './model';
import { attachmentUrl, decodeText, downloadAttachment, kindOf } from './quadroApi';

function parseCsv(text: string) {
  const delimiters = [';', ',', '\t'];
  const counts = [0, 0, 0];
  let quoted = false;
  for (const char of text.replace(/^(?:\r?\n)+/, '')) {
    if (char === '"') quoted = !quoted;
    if (quoted) continue;
    if (char === '\r' || char === '\n') break;
    const index = delimiters.indexOf(char);
    if (index !== -1) counts[index]++;
  }
  const delimiter = delimiters[counts.indexOf(Math.max(...counts))];
  const rows: string[][] = [];
  let count = 0;
  let row: string[] = [];
  let cell = '';
  let inQuote = false;
  const addRow = () => {
    row.push(cell);
    if (row.some(value => value.trim())) {
      count++;
      if (rows.length < 1000) rows.push(row);
    }
    row = [];
    cell = '';
  };
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuote) {
      if (char === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') inQuote = false;
      else cell += char;
    } else if (char === '"' && !cell) inQuote = true;
    else if (char === delimiter) { row.push(cell); cell = ''; }
    else if (char === '\r' || char === '\n') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      addRow();
    } else cell += char;
  }
  if (cell || row.length) addRow();
  return { rows, count };
}

export function AttachmentViewer({ file, onClose, onError }: {
  file: Attachment; onClose: () => void; onError: (error: unknown, message: string) => void;
}) {
  const pdfBody = useRef<HTMLDivElement>(null);
  const [csv, setCsv] = useState<ReturnType<typeof parseCsv>>();
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  type Pdf = Awaited<ReturnType<typeof import('./vendor/pdf.min.mjs')['getDocument']>['promise']>;
  const [document, setDocument] = useState<Pdf>();
  const isCsv = kindOf(file) === 'csv';
  const report = useRef(onError);

  useEffect(() => { report.current = onError; }, [onError]);
  useEffect(() => {
    const controller = new AbortController();
    let unload: (() => Promise<void>) | undefined;
    async function open() {
      try {
        const url = await attachmentUrl(file);
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error('Não foi possível carregar este arquivo.');
        const bytes = await response.arrayBuffer();
        if (controller.signal.aborted) return;
        if (isCsv) setCsv(parseCsv(decodeText(bytes)));
        else {
          const [lib, worker] = await Promise.all([
            import('./vendor/pdf.min.mjs'), import('./vendor/pdf.worker.min.mjs?url'),
          ]);
          if (controller.signal.aborted) return;
          lib.GlobalWorkerOptions.workerSrc = worker.default;
          const task = lib.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false });
          unload = () => task.destroy();
          const pdf = await task.promise;
          if (controller.signal.aborted) return;
          setDocument(pdf);
          setPages(pdf.numPages);
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        setFailed(true);
        report.current(error, 'Não foi possível abrir este arquivo aqui.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void open();
    return () => {
      controller.abort();
      void unload?.().catch(() => undefined);
    };
  }, [file, isCsv]);

  useEffect(() => {
    const mount = pdfBody.current;
    if (!document || !mount) return;
    let active = true;
    let cancel: (() => void) | undefined;
    void document.getPage(page).then(async pdfPage => {
      if (!active) return;
      const canvas = window.document.createElement('canvas');
      const base = pdfPage.getViewport({ scale: 1 });
      const displayWidth = Math.max(1, Math.min(mount.clientWidth, 900));
      const viewport = pdfPage.getViewport({ scale: displayWidth / base.width * Math.min(window.devicePixelRatio, 2) });
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      canvas.style.width = displayWidth + 'px';
      canvas.className = 'mx-auto max-w-full bg-white shadow';
      canvas.setAttribute('aria-label', 'Página ' + page);
      const render = pdfPage.render({ canvas, viewport });
      cancel = () => render.cancel();
      try {
        await render.promise;
        if (active) mount.replaceChildren(canvas);
      } finally {
        pdfPage.cleanup();
      }
    }).catch(error => {
      if (active) { setFailed(true); report.current(error, 'Não foi possível renderizar esta página.'); }
    });
    return () => { active = false; cancel?.(); };
  }, [document, page]);

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className="flex max-h-[90dvh] w-[calc(100%-2rem)] flex-col overflow-hidden sm:max-w-5xl">
        <DialogHeader className="pr-8 text-left">
          <DialogTitle className="break-all">{file.name}</DialogTitle>
          <DialogDescription>
            {isCsv && csv ? csv.count + ' linhas' + (csv.count > 1000 ? ' (mostrando as primeiras 1000)' : '')
              : pages ? 'Página ' + page + ' de ' + pages : kindOf(file).toUpperCase()}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => void downloadAttachment(file).catch(error => report.current(error, 'Falha ao baixar.'))}>
            <Download className="mr-2 h-4 w-4" /> Baixar
          </Button>
          {pages > 1 && <>
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</Button>
            <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>Próxima</Button>
          </>}
        </div>
        <div className="min-h-0 overflow-auto rounded-md border bg-muted/30 p-2">
          {loading && <p className="p-3 text-sm text-muted-foreground">Carregando arquivo…</p>}
          {failed && <p role="alert" className="p-3 text-sm">Não foi possível abrir este arquivo aqui. Tente o botão Baixar.</p>}
          {csv?.rows.length ? <Table>
            <TableHeader><TableRow>{csv.rows[0].map((cell, i) => <TableHead key={i} className="whitespace-nowrap">{cell}</TableHead>)}</TableRow></TableHeader>
            <TableBody>{csv.rows.slice(1).map((row, i) => <TableRow key={i}>{row.map((cell, j) =>
              <TableCell key={j} className="whitespace-nowrap">{cell}</TableCell>)}</TableRow>)}</TableBody>
          </Table> : null}
          {!isCsv && <div ref={pdfBody} />}
        </div>
      </DialogContent>
    </Dialog>
  );
}
