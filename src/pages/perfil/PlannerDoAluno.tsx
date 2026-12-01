/**
 * Aba Elite Planner do perfil do mentorando:
 * espelha a semana (Seg–Dom, sem horários fixos) combinando as RPs espaçadas
 * com as atividades planejadas (aulas, revisões teóricas, simulados, provas na
 * íntegra), mostra o % de Plano concluído e permite ao mentor sugerir/editar
 * atividades (bloqueado em modo "ver como").
 */
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { Bar, Btn, Card, ErrorBox, Loading, Pill, type Tom } from '@/components/ui';
import { Sheet } from '@/components/Sheet';
import { useEscopo } from '@/contexts/EscopoContext';
import { useMetricasLiberadas } from '@/hooks/useMetricas';
import {
  atualizarItemDoPlanner,
  criarItemDoPlanner,
  getAgendamentos,
  getItensDoPlanner,
  removerItemDoPlanner,
  type ItemDoPlanner,
  type TipoItemPlanner,
} from '@/lib/api/revision';
import { diaDe, rotuloDaEtapa } from '@/lib/calendario';

const NOMES_DIAS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

const ROTULO_TIPO: Record<TipoItemPlanner, { nome: string; tom: Tom }> = {
  aula: { nome: 'Aula', tom: 'amber' },
  revisao_teorica: { nome: 'Rev. Teórica', tom: 'neutral' },
  simulado: { nome: 'Simulado', tom: 'ok' },
  prova_integra: { nome: 'Prova na íntegra', tom: 'neutral' },
  estudo_livre: { nome: 'Estudo livre', tom: 'ok' },
};

function inicioSemanaSeg(base: Date, offsetSemanas: number): Date {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  const dia = d.getDay(); // 0=Dom, 1=Seg...
  const diffSeg = dia === 0 ? -6 : 1 - dia;
  d.setDate(d.getDate() + diffSeg + offsetSemanas * 7);
  return d;
}

function isoLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function PlannerDoAluno({ alunoId }: { alunoId: string }) {
  const liberado = useMetricasLiberadas();
  const { somenteLeitura } = useEscopo();
  const qc = useQueryClient();

  const hoje = useMemo(() => new Date(), []);
  const hojeIso = useMemo(() => diaDe(hoje), [hoje]);
  const [offset, setOffset] = useState(0);

  const dias = useMemo(() => {
    const ini = inicioSemanaSeg(hoje, offset);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(ini.getFullYear(), ini.getMonth(), ini.getDate() + i);
      const iso = isoLocal(d);
      return {
        iso,
        nome: NOMES_DIAS[i]!,
        numero: String(d.getDate()).padStart(2, '0'),
        ehHoje: iso === hojeIso,
      };
    });
  }, [hoje, hojeIso, offset]);

  const start = dias[0]!.iso;
  const end = dias[6]!.iso;

  const qAgendamentos = useQuery({
    queryKey: ['agendamentos-todos', alunoId],
    queryFn: () => getAgendamentos(alunoId, false),
    enabled: liberado,
    staleTime: 60_000,
  });

  const qPlanner = useQuery({
    queryKey: ['planner-aluno', alunoId, start, end],
    queryFn: () => getItensDoPlanner(alunoId, start, end),
    staleTime: 30_000,
  });

  // Modal de nova atividade sugerida pelo mentor
  const [aberto, setAberto] = useState(false);
  const [tipo, setTipo] = useState<TipoItemPlanner>('aula');
  const [titulo, setTitulo] = useState('');
  const [dataPrevista, setDataPrevista] = useState(hojeIso);
  const [duracao, setDuracao] = useState('');
  const [notas, setNotas] = useState('');

  const criar = useMutation({
    mutationFn: () =>
      criarItemDoPlanner({
        student_id: alunoId,
        kind: tipo,
        title: titulo.trim(),
        scheduled_date: dataPrevista,
        estimated_minutes: duracao.trim() ? Number(duracao) : null,
        notes: notas.trim(),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['planner-aluno', alunoId] });
      setAberto(false);
      setTitulo('');
      setDuracao('');
      setNotas('');
    },
  });

  const alternarConclusao = useMutation({
    mutationFn: (item: ItemDoPlanner) =>
      atualizarItemDoPlanner(item.id, { completed: !item.completed }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['planner-aluno', alunoId] }),
  });

  const remover = useMutation({
    mutationFn: (itemId: string) => removerItemDoPlanner(itemId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['planner-aluno', alunoId] }),
  });

  const { porDia, previstas, concluidas } = useMemo(() => {
    const mapa: Record<string, Array<{
      id: string;
      ehRp: boolean;
      rotuloTipo: string;
      tom: Tom;
      titulo: string;
      subtitulo: string;
      concluida: boolean;
      origemMentor?: boolean;
      plannerItem?: ItemDoPlanner;
    }>> = {};
    for (const d of dias) mapa[d.iso] = [];

    for (const ag of qAgendamentos.data ?? []) {
      const iso = ag.scheduled_date ? diaDe(new Date(ag.scheduled_date)) : '';
      if (!iso || !mapa[iso]) continue;
      mapa[iso]!.push({
        id: `rp-${ag.id}`,
        ehRp: true,
        rotuloTipo: rotuloDaEtapa(ag.stage),
        tom: ag.completed ? 'ok' : 'neutral',
        titulo: ag.theme_name,
        subtitulo: [ag.category_name, ag.suggested_questions ? `${ag.suggested_questions} q.` : null]
          .filter(Boolean)
          .join(' · '),
        concluida: ag.completed,
      });
    }

    for (const item of qPlanner.data ?? []) {
      if (!mapa[item.scheduled_date]) continue;
      const meta = ROTULO_TIPO[item.kind] ?? { nome: item.kind, tom: 'neutral' as Tom };
      mapa[item.scheduled_date]!.push({
        id: `pl-${item.id}`,
        ehRp: false,
        rotuloTipo: meta.nome,
        tom: meta.tom,
        titulo: item.title,
        subtitulo: [
          item.source === 'mentor' ? 'Sugerido pelo mentor' : 'Do aluno',
          item.estimated_minutes ? `${item.estimated_minutes} min` : null,
          item.notes || null,
        ]
          .filter(Boolean)
          .join(' · '),
        concluida: item.completed,
        origemMentor: item.source === 'mentor',
        plannerItem: item,
      });
    }

    let prev = 0;
    let conc = 0;
    for (const d of dias) {
      for (const it of mapa[d.iso]!) {
        prev += 1;
        if (it.concluida) conc += 1;
      }
    }
    return { porDia: mapa, previstas: prev, concluidas: conc };
  }, [dias, qAgendamentos.data, qPlanner.data]);

  const percentual = previstas > 0 ? Math.round((concluidas / previstas) * 100) : null;

  if (qPlanner.isLoading && !qPlanner.data) return <Loading />;
  if (qPlanner.error) return <ErrorBox error={qPlanner.error} onRetry={qPlanner.refetch} />;

  return (
    <div className="stack">
      <Card>
        <div className="hrow wrap" style={{ justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div className="hrow" style={{ gap: 8 }}>
              <CalendarDays size={18} />
              <h2 className="t-h2">Elite Planner da semana</h2>
            </div>
            <p className="t-small muted" style={{ marginTop: 4 }}>
              {start} a {end} · {previstas > 0
                ? `${concluidas} de ${previstas} atividades concluídas (${percentual}%)`
                : 'Nenhuma atividade prevista nesta semana'}
            </p>
          </div>

          <div className="hrow wrap" style={{ gap: 8 }}>
            <Btn kind="g" sm icon={ChevronLeft} onClick={() => setOffset(o => o - 1)}>Anterior</Btn>
            <Btn kind="g" sm onClick={() => setOffset(0)}>Hoje</Btn>
            <Btn kind="g" sm icon={ChevronRight} onClick={() => setOffset(o => o + 1)}>Próxima</Btn>
            {!somenteLeitura && (
              <Btn
                sm
                icon={Plus}
                onClick={() => {
                  setDataPrevista(hojeIso);
                  setAberto(true);
                }}
              >
                Sugerir atividade
              </Btn>
            )}
          </div>
        </div>

        {percentual !== null && (
          <div style={{ marginTop: 12 }}>
            <Bar p={percentual} />
          </div>
        )}
      </Card>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
          gap: 10,
        }}
      >
        {dias.map(d => {
          const itens = porDia[d.iso] ?? [];
          return (
            <Card key={d.iso}>
              <div className="hrow" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
                <div>
                  <div className="t-small muted" style={{ textTransform: 'uppercase', fontSize: 11 }}>{d.nome}</div>
                  <strong style={{ fontSize: 18 }}>{d.numero}</strong>
                </div>
                {d.ehHoje ? <Pill tone="ok">Hoje</Pill> : <span className="t-small muted">{itens.length || '—'}</span>}
              </div>

              {itens.length === 0 ? (
                <p className="t-small muted">Livre</p>
              ) : (
                <div className="stack" style={{ gap: 8 }}>
                  {itens.map(it => (
                    <div
                      key={it.id}
                      style={{
                        border: '1px solid var(--line)',
                        borderRadius: 10,
                        padding: '8px 10px',
                        opacity: it.concluida ? 0.65 : 1,
                      }}
                    >
                      <div className="hrow" style={{ justifyContent: 'space-between', gap: 6, marginBottom: 4 }}>
                        <Pill tone={it.tom}>{it.rotuloTipo}</Pill>
                        {it.concluida && <CheckCircle2 size={14} />}
                      </div>
                      <div
                        className="t-small"
                        style={{
                          fontWeight: 600,
                          textDecoration: it.concluida ? 'line-through' : 'none',
                        }}
                      >
                        {it.titulo}
                      </div>
                      {it.subtitulo && (
                        <div className="t-small muted" style={{ fontSize: 11, marginTop: 2 }}>
                          {it.subtitulo}
                        </div>
                      )}
                      {it.plannerItem && !somenteLeitura && (
                        <div className="hrow" style={{ gap: 6, marginTop: 6 }}>
                          <Btn
                            kind="g"
                            sm
                            onClick={() => alternarConclusao.mutate(it.plannerItem!)}
                            disabled={alternarConclusao.isPending}
                          >
                            {it.concluida ? 'Reabrir' : 'Concluir'}
                          </Btn>
                          <Btn
                            kind="g"
                            sm
                            icon={Trash2}
                            onClick={() => remover.mutate(it.plannerItem!.id)}
                            disabled={remover.isPending}
                          >
                            Remover
                          </Btn>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {aberto && (
        <Sheet
          titulo="Sugerir atividade no Elite Planner"
          fechar={() => setAberto(false)}
          aoEnviar={() => {
            if (!titulo.trim() || !dataPrevista) return;
            criar.mutate();
          }}
          enviar="Adicionar à semana"
          enviando={criar.isPending}
          desabilitado={!titulo.trim() || !dataPrevista}
          erro={criar.error}
        >
          <div className="stack">
            <label className="stack" style={{ gap: 4 }}>
              <span className="t-small">Tipo de atividade</span>
              <select
                className="inp"
                value={tipo}
                onChange={e => setTipo(e.target.value as TipoItemPlanner)}
              >
                <option value="aula">Aula</option>
                <option value="revisao_teorica">Revisão teórica</option>
                <option value="simulado">Simulado</option>
                <option value="prova_integra">Prova na íntegra</option>
                <option value="estudo_livre">Estudo livre</option>
              </select>
            </label>

            <label className="stack" style={{ gap: 4 }}>
              <span className="t-small">Título</span>
              <input
                className="inp"
                value={titulo}
                onChange={e => setTitulo(e.target.value)}
                placeholder="Ex.: Aula de Cardiologia ou Prova USP-SP 2025"
                maxLength={200}
                required
              />
            </label>

            <div className="hrow" style={{ gap: 8 }}>
              <label className="stack" style={{ gap: 4, flex: 1 }}>
                <span className="t-small">Dia</span>
                <input
                  className="inp"
                  type="date"
                  value={dataPrevista}
                  onChange={e => setDataPrevista(e.target.value)}
                  required
                />
              </label>
              <label className="stack" style={{ gap: 4, width: 130 }}>
                <span className="t-small">Duração (min)</span>
                <input
                  className="inp"
                  type="number"
                  min={5}
                  max={720}
                  value={duracao}
                  onChange={e => setDuracao(e.target.value)}
                  placeholder="45"
                />
              </label>
            </div>

            <label className="stack" style={{ gap: 4 }}>
              <span className="t-small">Orientação para o aluno (opcional)</span>
              <input
                className="inp"
                value={notas}
                onChange={e => setNotas(e.target.value)}
                placeholder="Ex.: Assistir antes da RP2 de sexta"
              />
            </label>
          </div>
        </Sheet>
      )}
    </div>
  );
}
