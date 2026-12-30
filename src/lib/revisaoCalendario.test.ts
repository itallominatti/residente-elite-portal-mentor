import { describe, expect, it } from 'vitest';
import type { Agendamento, ItemDoCalendario } from '@/lib/api/revision';
import {
  agruparAgendamentosPorTema,
  classificarDias,
  deslocarMes,
  diasDoMes,
  filtrarAgendamentos,
  horaDoItem,
  intervaloDoMes,
  rotuloDoMes,
} from '@/lib/revisaoCalendario';

const ag = (over: Partial<Agendamento> = {}): Agendamento => ({
  id: '1',
  theme_id: 't1',
  theme_name: 'Cirurgia bariátrica + DRGE',
  category_name: 'Cirurgia Geral',
  stage: 'segunda',
  scheduled_date: '2026-11-22T12:00:00-03:00',
  completed: false,
  completed_at: null,
  suggested_questions: null,
  rescheduled_count: 1,
  ...over,
});

describe('revisaoCalendario', () => {
  it('monta grade mensal completa começando na segunda e terminando no domingo', () => {
    const celulas = diasDoMes(2026, 11); // Novembro 2026 começa no domingo (dia 1)
    expect(celulas[0]).toEqual({ dia: '2026-10-26', numero: 26, foraDoMes: true });
    expect(celulas[6]).toEqual({ dia: '2026-11-01', numero: 1, foraDoMes: false });
    expect(celulas.at(-1)).toEqual({ dia: '2026-12-06', numero: 6, foraDoMes: true });
    expect(celulas.length % 7).toBe(0);
    expect(celulas.filter(c => !c.foraDoMes)).toHaveLength(30);
    expect(intervaloDoMes(2026, 11)).toEqual({ start: '2026-11-01', end: '2026-11-30' });
    expect(rotuloDoMes(2026, 11)).toBe('Novembro 2026');
  });

  it('desloca meses virando o ano corretamente', () => {
    expect(deslocarMes(2026, 12, 1)).toEqual({ ano: 2027, mes: 1 });
    expect(deslocarMes(2026, 1, -1)).toEqual({ ano: 2025, mes: 12 });
  });

  it('classifica dias com atrasada, concluída, agendada e itens isolados', () => {
    const lista: Agendamento[] = [
      ag({ id: 'a', scheduled_date: '2026-11-16T12:00:00-03:00', completed: true, completed_at: '2026-11-16T15:00:00-03:00' }),
      ag({ id: 'b', scheduled_date: '2026-11-22T12:00:00-03:00', completed: false }),
      ag({ id: 'c', scheduled_date: '2026-11-29T12:00:00-03:00', completed: false }),
    ];
    const itens: ItemDoCalendario[] = [{
      kind: 'isolated_revision', id: 'i1', date: '2026-11-22', occurred_at: '2026-11-22T20:30:00-03:00',
      title: 'DRGE', theme_id: 't1', category_name: 'Cirurgia Geral', questions_total: 15, questions_correct: 13, accuracy_percentage: 87,
    }];
    const mapa = classificarDias(lista, itens, '2026-11-25');
    expect(mapa['2026-11-16']).toEqual({ agendada: false, concluida: true, atrasada: false, comItens: false });
    expect(mapa['2026-11-22']).toEqual({ agendada: false, concluida: false, atrasada: true, comItens: true });
    expect(mapa['2026-11-29']).toEqual({ agendada: true, concluida: false, atrasada: false, comItens: false });
  });

  it('filtra por busca sem acento, status e data selecionada', () => {
    const lista = [
      ag({ id: '1', theme_name: 'Cirurgia bariátrica + DRGE', scheduled_date: '2026-11-22T12:00:00-03:00', completed: false }),
      ag({ id: '2', theme_name: 'Epilepsia', scheduled_date: '2026-11-16T12:00:00-03:00', completed: true, completed_at: '2026-11-16T14:00:00-03:00' }),
      ag({ id: '3', theme_name: 'Cirurgia do trauma', scheduled_date: '2026-11-29T12:00:00-03:00', completed: false }),
    ];
    expect(filtrarAgendamentos(lista, { busca: 'bariatrica', status: 'atrasadas', dataSelecionada: null, hoje: '2026-11-25' }).map(x => x.id)).toEqual(['1']);
    expect(filtrarAgendamentos(lista, { busca: '', status: 'todas', dataSelecionada: '2026-11-29', hoje: '2026-11-25' }).map(x => x.id)).toEqual(['3']);
    expect(filtrarAgendamentos(lista, { busca: '', status: 'concluidas', dataSelecionada: null, hoje: '2026-11-25' }).map(x => x.id)).toEqual(['2']);
  });

  it('agrupa agendamentos por tema em ordem cronológica e extrai hora do item', () => {
    const mapa = agruparAgendamentosPorTema([
      ag({ id: 'b', theme_id: 't1', scheduled_date: '2026-11-22T12:00:00-03:00' }),
      ag({ id: 'a', theme_id: 't1', scheduled_date: '2026-11-16T12:00:00-03:00' }),
    ]);
    expect(mapa.get('t1')?.map(x => x.id)).toEqual(['a', 'b']);
    expect(horaDoItem('2026-11-22T22:40:11-03:00')).toBe('22:40');
  });
});
