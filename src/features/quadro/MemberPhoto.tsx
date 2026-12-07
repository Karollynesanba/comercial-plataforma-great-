import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { MemberAvatar } from './MemberAvatar';
import type { Member } from './model';

async function resizePhoto(file: File) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Escolha uma imagem JPG, PNG ou WebP.');
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 160;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Não foi possível processar a foto.');
    const size = Math.min(image.width, image.height);
    context.fillStyle = '#fff';
    context.fillRect(0, 0, 160, 160);
    context.drawImage(image, (image.width - size) / 2, (image.height - size) / 2, size, size, 0, 0, 160, 160);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    image.close();
  }
}

export function MemberPhoto({ member, onSave }: {
  member: Member; onSave: (email: string, photo?: string) => Promise<boolean>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(file?: File) {
    setBusy(true);
    setError('');
    try {
      const photo = file ? await resizePhoto(file) : undefined;
      if (!await onSave(member.email, photo)) setError('Não foi possível salvar a foto.');
    } catch {
      setError('Não foi possível ler a foto. Escolha uma imagem JPG, PNG ou WebP.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="flex flex-wrap items-center gap-1">
    <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden aria-label={'Foto de ' + member.name}
      onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (file) void save(file);
      }} />
    <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full" disabled={busy}
      aria-label={'Selecionar foto de ' + member.name} onClick={() => input.current?.click()}>
      <MemberAvatar name={member.name} photo={member.foto} />
    </Button>
    <Button variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>
      {member.foto ? 'Trocar foto' : '+ Foto'}
    </Button>
    {member.foto && <Button variant="ghost" size="sm" disabled={busy} onClick={() => void save()}>Tirar foto</Button>}
    {error && <p role="status" className="basis-full text-xs text-destructive">{error}</p>}
  </div>;
}
