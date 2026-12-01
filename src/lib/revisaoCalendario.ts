/**
 * Regras puras do calendário mensal de revisões e temas de estudo do aluno.
 * Todas as datas são tratadas no fuso de São Paulo via `diaDe`.
 */
import type { Agendamento, ItemDoCalendario } from '@/lib/api/revision';
import { diaDe, revisaoAtrasada } from '@/lib/calendario';

export type FiltroStatusRevisao = 'todas' | 'pendentes' | 'atrasadas' | 'concluidas';

export interface CelulaDoMes {
  dia: string;        // YYYY-MM-DD
  numero: number;     // 1..31
  foraDoMes: boolean;
}

export interface MarcacaoDoDia {
  agendada: boolean;
  concluida: boolean;
  atrasada: boolean;
  comItens: boolean;
}

const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const pad2 = (n: number) => String(n).padStart(2, '0');
const fmt = (ano: number, mes: number, dia: number) => `${ano}-${pad2(mes)}-${pad2(dia)}`;
const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Rótulo legível do mês (ex.: "Novembro 2026"). `mes` é 1..12. */
export function rotuloDoMes(ano: number, mes: number): string {
  return `${MESES[mes - 1] ?? ''} ${ano}`;
}

/** Soma ou subtrai meses (mes em 1..12). */
export function deslocarMes(ano: number, mes: number, delta: number): { ano: number; mes: number } {
  const d = new Date(Date.UTC(ano, mes - 1 + delta, 1));
  return { ano: d.getUTCFullYear(), mes: d.getUTCMonth() + 1 };
}

/** Primeiro e último dia do mês (`YYYY-MM-DD`), para consultar `calendar-items`. */
export function intervaloDoMes(ano: number, mes: number): { start: string; end: string } {
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  return { start: fmt(ano, mes, 1), end: fmt(ano, mes, ultimo) };
}

/** Grade completa do mês (domingo a sábado, 5 ou 6 semanas). `mes` é 1..12. */
export function diasDoMes(ano: number, mes: number): CelulaDoMes[] {
  const primeiro = new Date(Date.UTC(ano, mes - 1, 1));
  const inicioSemana = primeiro.getUTCDay(); // 0 = domingo
  const diasNoMes = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const totalCelulas = Math.ceil((inicioSemana + diasNoMes) / 7) * 7;

  const saida: CelulaDoMes[] = [];
  for (let i = 0; i < totalCelulas; i++) {
    const d = new Date(Date.UTC(ano, mes - 1, 1 - inicioSemana + i));
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    const day = d.getUTCDate();
    saida.push({
      dia: fmt(y, m, day),
      numero: day,
      foraDoMes: y !== ano || m !== mes,
    });
  }
  return saida;
}

/** Marca cada dia (`YYYY-MM-DD`) com os tipos de revisão/atividade que acontecem nele. */
export function classificarDias(
  agendamentos: Agendamento[],
  itens: ItemDoCalendario[],
  hoje: string,
): Record<string, MarcacaoDoDia> {
  const mapa: Record<string, MarcacaoDoDia> = {};
  const garantir = (dia: string) => (mapa[dia] ??= { agendada: false, concluida: false, atrasada: false, comItens: false });

  for (const a of agendamentos) {
    const dia = diaDe(a.scheduled_date);
    if (!dia) continue;
    const m = garantir(dia);
    if (a.completed) {
      m.concluida = true;
    } else if (revisaoAtrasada(a, hoje)) {
      m.atrasada = true;
    } else {
      m.agendada = true;
    }
  }
  for (const it of itens) {
    if (!it.date) continue;
    garantir(it.date).comItens = true;
  }
  return mapa;
}

/** Filtra agendamentos pela busca de tema, status e dia selecionado no calendário. */
export function filtrarAgendamentos(
  agendamentos: Agendamento[],
  opcoes: { busca: string; status: FiltroStatusRevisao; dataSelecionada: string | null; hoje: string },
): Agendamento[] {
  const q = norm(opcoes.busca.trim());
  const filtrados = agendamentos.filter(a => {
    if (q && !norm(a.theme_name).includes(q) && !norm(a.category_name ?? '').includes(q)) return false;
    if (opcoes.status === 'pendentes' && a.completed) return false;
    if (opcoes.status === 'atrasadas' && !revisaoAtrasada(a, opcoes.hoje)) return false;
    if (opcoes.status === 'concluidas' && !a.completed) return false;
    if (opcoes.dataSelecionada && diaDe(a.scheduled_date) !== opcoes.dataSelecionada) return false;
    return true;
  });

  return [...filtrados].sort((a, b) => {
    if (opcoes.status === 'concluidas') {
      return (b.completed_at ?? b.scheduled_date).localeCompare(a.completed_at ?? a.scheduled_date);
    }
    return a.scheduled_date.localeCompare(b.scheduled_date);
  });
}

/** Agrupa agendamentos por `theme_id` ordenados cronologicamente. */
export function agruparAgendamentosPorTema(agendamentos: Agendamento[]): Map<string, Agendamento[]> {
  const mapa = new Map<string, Agendamento[]>();
  for (const a of agendamentos) {
    const chave = a.theme_id || a.theme_name;
    const lista = mapa.get(chave);
    if (lista) lista.push(a);
    else mapa.set(chave, [a]);
  }
  for (const lista of mapa.values()) {
    lista.sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));
  }
  return mapa;
}

/** Hora de Brasília como o servidor mandou (`...T22:40:11-03:00`). */
export function horaDoItem(occurredAt: string): string {
  const m = /T(\d{2}):(\d{2})/.exec(occurredAt);
  return m ? `${m[1]}:${m[2]}` : '';
}
