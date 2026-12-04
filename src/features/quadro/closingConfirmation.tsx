import { pending } from './model';
import type { Board, Task } from './model';
import type { Confirmation } from './QuadroFields';

export const closingConfirmation = (task: Task, board: Board, confirm: () => void, openChecklist?: () => void): Confirmation => {
  const items = pending(task);
  return {
    title: 'Marcar ' + (task.title || 'lead') + ' como fechado?',
    description: 'Ainda faltam ' + items.length + (items.length === 1 ? ' item' : ' itens') + ' do checklist do funil:',
    details: <ul className="ml-5 max-h-52 list-disc overflow-auto text-sm">
      {items.map((item, index) => <li key={index}>
        {item.t} ({board.onbCols.find(column => column.id === item.etapa)?.name ?? 'Outros'})
      </li>)}
    </ul>,
    label: 'Fechar venda mesmo assim',
    confirm,
    secondary: openChecklist ? { label: 'Abrir checklist', run: openChecklist } : undefined,
  };
};
