import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

export function MemberAvatar({ name, photo, className }: { name: string; photo?: string; className?: string }) {
  const parts = name.trim().split(/\s+/);
  const initials = (parts[0]?.[0] || '?') + (parts.length > 1 ? parts[parts.length - 1]?.[0] ?? '' : '');
  return <Avatar title={name} className={cn('h-6 w-6 shrink-0', className)}>
    {photo && <AvatarImage className="object-cover" src={photo} alt="" />}
    <AvatarFallback className="text-[10px] font-bold uppercase">{initials}</AvatarFallback>
  </Avatar>;
}
