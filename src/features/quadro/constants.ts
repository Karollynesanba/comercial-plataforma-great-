export const ONB_CK = {
  novo:["Registrar lead na planilha / CRM","Identificar a origem do lead","Conferir o Instagram da Dra."],
  contato:["Enviar primeira mensagem no WhatsApp","Apresentar a Assessoria GREAT","Enviar vídeo institucional e cases"],
  qualif:["Entender especialidade e procedimento foco","Verificar investimento disponível em tráfego","Entender momento da clínica e objetivo","Confirmar quem decide a contratação"],
  reuniao:["Agendar reunião de diagnóstico","Enviar lembrete no dia","Realizar reunião seguindo o roteiro comercial"],
  proposta:["Montar proposta com o pacote indicado","Enviar proposta","Agendar retorno da proposta"],
  negociacao:["Tratar objeções","Alinhar condições de pagamento","Enviar contrato"],
  perdido:["Registrar motivo da perda","Programar data de reativação"],
  entregue:["Contrato assinado","Pagamento confirmado","Preencher a Planilha de Vendas","Enviar mensagem de boas-vindas à Dra."]};

export const PACOTES = {
  "Completo":["Head","Designer","Roteiro / vídeo","Gestor de tráfego","Atendimento","Diretor","Financeiro"],
  "Tráfego + Criativos":["Head","Gestor de tráfego","Designer","Editora de vídeo","Diretor","Financeiro"],
  "Somente Atendimento":["Atendente","Head","Financeiro","Diretor"],
  "Somente Tráfego":["Gestor de tráfego","Head","Diretor","Financeiro"],
  "Nova Era":["Designer","Treinamento comercial","Head","Roteiro / vídeo","Financeiro","Diretor"],
  "Tráfego + Artes + IA":["Gestor","Designer","Responsável pela IA","Coordenação","Head","Financeiro"],
  "Tráfego + Consultoria":["Gestor","Consultor","Head","Financeiro","Diretor"],
  "IA":["Responsável pela IA","Head","Diretor","Financeiro"],
  "Tráfego + Roteiro":["Gestor","Roteiros","Head","Diretor","Financeiro"],
  "Tráfego + IA":["Gestor","Responsável pela IA","Head","Diretor","Financeiro"],
  "Tráfego + Atendimento":["Gestor","Atendente","Head","Diretor","Financeiro"],
  "Atendimento + Artes":["Atendente","Designer","Head","Diretor","Financeiro"]};

export const ORIGENS = ["Tráfego pago","Instagram orgânico","Indicação","Prospecção ativa","Evento / parceria","Cliente antigo","Outro"];

export const MOTIVOS = ["Preço / investimento","Sem verba para tráfego","Fechou com outra agência","Sem retorno","Não é o momento","Não é perfil (fora do ICP)","Outro"];

export const WAIT_OPTS = ["","Lead / Dra.","Financeiro","Diretor","Jurídico / contrato","Interno"];

export const PRIOS = [
  { id: 'urgente', label: 'Urgente', tone: 'border-l-destructive' },
  { id: 'alta', label: 'Alta', tone: 'border-l-warning' },
  { id: 'media', label: 'Média', tone: 'border-l-primary' },
  { id: 'baixa', label: 'Baixa', tone: 'border-l-muted-foreground' },
];

export const FINAL_IDS = ['done', 'perdido', 'entregue'];
export const DEFAULT_BOARD = {
  tabs: [
    { id: 'onb', name: 'Funil de vendas', cats: ['Novo lead'] },
    { id: 'prosp', name: 'Prospecção', cats: ['Prospecção ativa', 'Lista de leads', 'Indicações', 'Eventos / parcerias', 'Conteúdo / social selling', 'Outros'] },
    { id: 'follow', name: 'Follow-up', cats: ['Follow-up de lead', 'Reagendamento de reunião', 'Reativação de lead frio', 'Outros'] },
    { id: 'prop', name: 'Propostas e contratos', cats: ['Montar proposta', 'Enviar contrato', 'Cobrança / pagamento', 'Renovação / upsell', 'Outros'] },
    { id: 'gest', name: 'Gestão comercial', cats: ['Metas e resultados', 'Reunião comercial', 'Treinamento / script', 'Processos', 'Outros'] },
  ],
  cols: [
    { id: 'todo', name: 'A fazer' }, { id: 'today', name: 'Hoje' },
    { id: 'doing', name: 'Em andamento' }, { id: 'waiting', name: 'Aguardando retorno' },
    { id: 'done', name: 'Concluído' },
  ],
  onbCols: [
    { id: 'novo', name: 'Novo lead' }, { id: 'contato', name: 'Primeiro contato' },
    { id: 'qualif', name: 'Qualificação' }, { id: 'reuniao', name: 'Reunião agendada' },
    { id: 'proposta', name: 'Proposta enviada' }, { id: 'negociacao', name: 'Negociação' },
    { id: 'perdido', name: 'Perdido' }, { id: 'entregue', name: 'Fechado (ganho)' },
  ],
};
