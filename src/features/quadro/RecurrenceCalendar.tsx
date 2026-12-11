import { useState } from 'react';
import { ptBR } from 'date-fns/locale';
import { Calendar } from '@/components/ui/calendar';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { dateKey, shortDate } from './model';

const fromKey = (key: string) => new Date(key + 'T12:00:00');

export function RecurrenceCalendar({ days, instance, onChange }: {
  days: string[]; instance?: string; onChange: (days: string[]) => void;
}) {
  const today = dateKey();
  const [enabled, setEnabled] = useState(days.length > 0);
  const [month, setMonth] = useState(() => fromKey(days.find(day => day >= today) ?? today));
  const selected = days.filter(day => day >= today);
  return <section className="grid gap-2 sm:col-span-2">
    <label className="flex items-center gap-2 rounded-md border p-3 text-sm">
      <Checkbox checked={enabled} onCheckedChange={checked => {
        setEnabled(checked === true);
        if (!checked) onChange([]);
      }} />
      <span><strong>Tarefa recorrente</strong>{instance ? ' · ocorrência de ' + shortDate(instance)
        : ' · escolha no calendário os dias em que ela deve se repetir'}</span>
    </label>
    {enabled && <div className="max-w-sm space-y-2 rounded-md border p-2">
      <Calendar
        locale={ptBR} mode="multiple" month={month} onMonthChange={setMonth}
        selected={days.map(fromKey)} disabled={{ before: new Date(today + 'T00:00:00') }}
        onSelect={dates => onChange((dates ?? []).map(dateKey).sort())}
      />
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant="outline" onClick={() => {
          const year = month.getFullYear();
          const index = month.getMonth();
          const weekdays = Array.from({ length: new Date(year, index + 1, 0).getDate() }, (_, day) => new Date(year, index, day + 1))
            .filter(date => date.getDay() % 6 !== 0 && dateKey(date) >= today).map(dateKey);
          onChange([...new Set([...days, ...weekdays])].sort());
        }}>Marcar dias úteis do mês</Button>
        <Button size="sm" variant="outline" onClick={() => onChange(days.filter(day => !day.startsWith(dateKey(month).slice(0, 7))))}>
          Limpar este mês
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{selected.length
        ? selected.length + (selected.length === 1 ? ' dia marcado: ' : ' dias marcados: ') +
          selected.slice(0, 12).map(shortDate).join(', ') + (selected.length > 12 ? '…' : '')
        : 'Clique nos dias em que a tarefa deve aparecer.'}</p>
      {instance && <p className="text-xs text-muted-foreground">A mudança vale para todas as próximas tarefas desta recorrência.</p>}
    </div>}
  </section>;
}
