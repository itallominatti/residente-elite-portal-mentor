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
  getCatalogoPlannerDoAluno,
  getEvolucao,
  getItensDoPlanner,
  getSnapshotsAdaptativos,
  getStatusSemanaPlanner,
  removerItemDoPlanner,
  type ItemCatalogoPlanner,
  type ItemDoPlanner,
  type TemaDaEvolucao,
  type TipoItemPlanner,
} from '@/lib/api/revision';
import { diaDe, rotuloDaEtapa } from '@/lib/calendario';

const NOMES_DIAS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

const ROTULO_TIPO: Record<TipoItemPlanner, { nome: string; tone: Tom }> = {
  tema: { nome: 'Tema', tone: 'amber' },
  aula: { nome: 'Videoaula', tone: 'amber' },
  revisao_teorica: { nome: 'Rev. Teórica', tone: 'neutral' },
  simulado: { nome: 'Simulado', tone: 'ok' },
  flashcard: { nome: 'Flashcards', tone: 'ok' },
  prova_integra: { nome: 'Prova na íntegra', tone: 'neutral' },
  estudo_livre: { nome: 'Estudo livre', tone: 'ok' },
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

  const qSemana = useQuery({
    queryKey: ['planner-semana', alunoId, start],
    queryFn: () => getStatusSemanaPlanner(alunoId, start),
    staleTime: 30_000,
  });

  const qSnapshots = useQuery({
    queryKey: ['adaptive-snapshots', alunoId],
    queryFn: () => getSnapshotsAdaptativos(alunoId, 6),
    enabled: liberado,
    staleTime: 60_000,
  });

  const qEvolucao = useQuery({
    queryKey: ['evolucao-planner', alunoId],
    queryFn: () => getEvolucao(alunoId),
    enabled: liberado,
    staleTime: 60_000,
  });

  const metricasPorTema = useMemo(() => {
    const porId = new Map<string, TemaDaEvolucao>();
    const porNome = new Map<string, TemaDaEvolucao>();
    for (const t of qEvolucao.data?.temas ?? []) {
      porId.set(t.theme_id, t);
      if (t.theme_name) porNome.set(t.theme_name.trim().toLowerCase(), t);
    }
    return { porId, porNome };
  }, [qEvolucao.data?.temas]);

  // Modal de nova atividade sugerida pelo mentor (com ou sem dia fixo -> bandeja semanal)
  const [aberto, setAberto] = useState(false);
  const [tipo, setTipo] = useState<TipoItemPlanner>('tema');
  const [modoOrigem, setModoOrigem] = useState<'plataforma' | 'generico'>('plataforma');
  const [buscaCatalogo, setBuscaCatalogo] = useState('');
  const [itemCatalogo, setItemCatalogo] = useState<ItemCatalogoPlanner | null>(null);
  const [titulo, setTitulo] = useState('');
  const [naBandejaSemanal, setNaBandejaSemanal] = useState(true);
  const [dataPrevista, setDataPrevista] = useState(hojeIso);
  const [duracao, setDuracao] = useState('');
  const [notas, setNotas] = useState('');

  const temCatalogo = tipo !== 'estudo_livre';

  const qCatalogo = useQuery({
    queryKey: ['planner-catalogo-aluno', alunoId, tipo, buscaCatalogo],
    queryFn: () => getCatalogoPlannerDoAluno(alunoId, tipo, buscaCatalogo),
    enabled: aberto && temCatalogo && modoOrigem === 'plataforma',
    staleTime: 30_000,
  });

  const selecionarDoCatalogo = (item: ItemCatalogoPlanner) => {
    setItemCatalogo(item);
    setTitulo(item.title);
    setDuracao(item.duration_minutes ? String(item.duration_minutes) : '');
  };

  const trocarTipo = (novoTipo: TipoItemPlanner) => {
    setTipo(novoTipo);
    setItemCatalogo(null);
    setBuscaCatalogo('');
    if (novoTipo === 'estudo_livre') {
      setModoOrigem('generico');
    } else {
      setModoOrigem('plataforma');
      setTitulo('');
      setDuracao('');
    }
  };

  const criar = useMutation({
    mutationFn: () =>
      criarItemDoPlanner({
        student_id: alunoId,
        kind: tipo,
        title: titulo.trim(),
        scheduled_date: naBandejaSemanal ? null : dataPrevista,
        suggested_week_start: naBandejaSemanal ? start : null,
        estimated_minutes: duracao.trim() ? Number(duracao) : null,
        notes: notas.trim(),
        video_id: modoOrigem === 'plataforma' ? (itemCatalogo?.video_id ?? null) : null,
        exam_id: modoOrigem === 'plataforma' ? (itemCatalogo?.exam_id ?? null) : null,
        category_id: modoOrigem === 'plataforma' ? (itemCatalogo?.category_id ?? null) : null,
        theme_tag: modoOrigem === 'plataforma' ? (itemCatalogo?.theme_tag ?? '') : '',
        theme_ids:
          modoOrigem === 'plataforma' && itemCatalogo?.theme_id
            ? [itemCatalogo.theme_id]
            : undefined,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['planner-aluno', alunoId] });
      qc.invalidateQueries({ queryKey: ['planner-semana', alunoId] });
      setAberto(false);
      setItemCatalogo(null);
      setBuscaCatalogo('');
      setTitulo('');
      setDuracao('');
      setNotas('');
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
      peso?: string | null;
      questoesFeitas?: number;
      questoesAcertadas?: number;
      acuracia?: number | null;
    }>> = {};
    for (const d of dias) mapa[d.iso] = [];

    for (const ag of qAgendamentos.data ?? []) {
      const iso = ag.scheduled_date ? diaDe(new Date(ag.scheduled_date)) : '';
      if (!iso || !mapa[iso]) continue;
      const stats =
        (ag.theme_id ? metricasPorTema.porId.get(ag.theme_id) : undefined) ??
        metricasPorTema.porNome.get((ag.theme_name || '').trim().toLowerCase());
      const feitas = stats?.total_questions_done ?? 0;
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
        peso: stats?.theme_weight ?? null,
        questoesFeitas: feitas,
        questoesAcertadas: stats?.total_questions_correct ?? 0,
        acuracia: feitas > 0 ? stats?.overall_accuracy ?? null : null,
      });
    }

    for (const item of qPlanner.data ?? []) {
      if (!item.scheduled_date || !mapa[item.scheduled_date]) continue;
      const meta = ROTULO_TIPO[item.kind] ?? { nome: item.kind, tone: 'neutral' as Tom };
      const stats =
        item.kind === 'tema'
          ? metricasPorTema.porNome.get((item.title || '').trim().toLowerCase())
          : undefined;
      const feitas = stats?.total_questions_done ?? 0;
      mapa[item.scheduled_date]!.push({
        id: `pl-${item.id}`,
        ehRp: false,
        rotuloTipo: meta.nome,
        tom: meta.tone,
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
        peso: stats?.theme_weight ?? null,
        questoesFeitas: stats ? feitas : undefined,
        questoesAcertadas: stats ? stats.total_questions_correct : undefined,
        acuracia: stats && feitas > 0 ? stats.overall_accuracy : null,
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
  }, [dias, qAgendamentos.data, qPlanner.data, metricasPorTema]);

  const percentual = previstas > 0 ? Math.round((concluidas / previstas) * 100) : null;

  if (qPlanner.isLoading && !qPlanner.data) return <Loading />;
  if (qPlanner.error) return <ErrorBox error={qPlanner.error} onRetry={qPlanner.refetch} />;

  return (
    <div className="stack">
      <Card>
        <div className="hrow wrap" style={{ justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div className="hrow wrap" style={{ gap: 8 }}>
              <CalendarDays size={18} />
              <h2 className="t-h2">Elite Planner da semana</h2>
              {qSemana.data?.has_mentor_plan && (
                <Pill tone={qSemana.data.confirmed ? 'ok' : 'amber'}>
                  {qSemana.data.confirmed
                    ? 'Semana confirmada pelo aluno'
                    : 'Aguardando confirmação do aluno'}
                </Pill>
              )}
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

      {(qPlanner.data ?? []).some(x => !x.scheduled_date) && (
        <Card>
          <div className="hrow wrap" style={{ justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
            <div>
              <h3 className="t-h3">Bandeja semanal sugerida (aguardando aluno arrastar)</h3>
              <p className="t-small muted">
                Aparece no topo do Elite Planner do aluno nesta semana até ele arrastar para o dia escolhido.
              </p>
            </div>
          </div>
          <div className="hrow wrap" style={{ gap: 8 }}>
            {(qPlanner.data ?? [])
              .filter(x => !x.scheduled_date)
              .map(it => {
                const meta = ROTULO_TIPO[it.kind] ?? { nome: it.kind, tone: 'neutral' as Tom };
                return (
                    <div
                      key={it.id}
                      className="hrow"
                      style={{
                        gap: 8,
                        padding: '8px 10px',
                        border: '1px solid var(--border)',
                        borderRadius: 10,
                      }}
                    >
                      {it.thumbnail_url && (
                        <img
                          src={it.thumbnail_url}
                          alt={it.title}
                          style={{
                            width: 48,
                            height: 28,
                            objectFit: 'cover',
                            borderRadius: 6,
                            flexShrink: 0,
                          }}
                        />
                      )}
                      <Pill tone={meta.tone}>{meta.nome}</Pill>
                      <span className="t-small" style={{ fontWeight: 600 }}>{it.title}</span>
                    {!somenteLeitura && (
                      <Btn
                        kind="g"
                        sm
                        icon={Trash2}
                        aria-label="Remover sugestão"
                        onClick={() => remover.mutate(it.id)}
                      />
                    )}
                  </div>
                );
              })}
          </div>
        </Card>
      )}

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
                        borderLeft: `3px solid ${
                          it.concluida
                            ? 'var(--ok, #16a34a)'
                            : it.ehRp
                            ? 'var(--teal, #0e7490)'
                            : 'var(--amber, #d97706)'
                        }`,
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
                      {(it.peso || typeof it.questoesFeitas === 'number') && (
                        <div
                          className="hrow wrap"
                          style={{
                            gap: 4,
                            marginTop: 6,
                            paddingTop: 6,
                            borderTop: '1px solid var(--line)',
                          }}
                        >
                          {it.peso && (
                            <Pill tone={it.peso === 'A' ? 'bad' : it.peso === 'B' ? 'amber' : 'neutral'}>
                              Peso {it.peso}
                            </Pill>
                          )}
                          {typeof it.acuracia === 'number' ? (
                            <Pill tone={it.acuracia >= 75 ? 'ok' : it.acuracia >= 60 ? 'amber' : 'bad'}>
                              {Math.round(it.acuracia)}% ({it.questoesAcertadas ?? 0}/{it.questoesFeitas ?? 0} q.)
                            </Pill>
                          ) : it.ehRp ? (
                            <span className="t-small muted" style={{ fontSize: 10 }}>
                              Sem questões
                            </span>
                          ) : null}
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

      {liberado && (
        <Card>
          <div className="hrow wrap" style={{ justifyContent: 'space-between', gap: 8, marginBottom: 12 }}>
            <div>
              <h3 className="t-h3">Supervisão do Motor Adaptativo (INR)</h3>
              <p className="t-small muted" style={{ marginTop: 2 }}>
                Evolução de INR anterior → atual por subtema e motivos de composição das RPs congeladas pelo Elitinho.
              </p>
            </div>
            <Pill tone="neutral">
              {(qSnapshots.data ?? []).length} {(qSnapshots.data ?? []).length === 1 ? 'sessão' : 'sessões'}
            </Pill>
          </div>

          {!qSnapshots.data || qSnapshots.data.length === 0 ? (
            <p className="t-small muted">
              Nenhuma sessão adaptativa congelada ainda para este aluno. Assim que ele iniciar um Bloco Personalizado, os índices INR aparecerão aqui.
            </p>
          ) : (
            <div className="stack" style={{ gap: 12 }}>
              {qSnapshots.data.map(snap => (
                <div
                  key={snap.id}
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: 10,
                    padding: 12,
                  }}
                >
                  <div className="hrow wrap" style={{ justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
                    <div className="hrow wrap" style={{ gap: 8 }}>
                      <Pill tone="amber">{snap.rp_label}</Pill>
                      <strong className="t-body">{snap.theme_name}</strong>
                      <span className="t-small muted">
                        {snap.total_questions}/{snap.n_requested} questões
                      </span>
                    </div>
                    <div className="hrow wrap" style={{ gap: 6 }}>
                      {Object.entries(snap.vagas_planejadas).map(([bloco, qtd]) => (
                        <Pill key={bloco} tone="neutral">
                          Bloco {bloco}: {qtd}
                        </Pill>
                      ))}
                      <Pill tone={snap.attempt_finished ? 'ok' : 'neutral'}>
                        {snap.attempt_finished
                          ? `Concluída${snap.attempt_score !== null ? ` (${Math.round(snap.attempt_score)}%)` : ''}`
                          : 'Em andamento'}
                      </Pill>
                    </div>
                  </div>

                  {snap.subtemas.length > 0 && (
                    <div style={{ overflowX: 'auto' }}>
                      <table className="tbl" style={{ width: '100%', fontSize: 12 }}>
                        <thead>
                          <tr>
                            <th style={{ textAlign: 'left', padding: '4px 6px' }}>Subtema</th>
                            <th style={{ textAlign: 'right', padding: '4px 6px' }}>n / m</th>
                            <th style={{ textAlign: 'right', padding: '4px 6px' }}>Q / F</th>
                            <th style={{ textAlign: 'right', padding: '4px 6px' }}>C</th>
                            <th style={{ textAlign: 'right', padding: '4px 6px' }}>INR anterior → atual</th>
                            <th style={{ textAlign: 'right', padding: '4px 6px' }}>M_ef</th>
                          </tr>
                        </thead>
                        <tbody>
                          {snap.subtemas.map(s => (
                            <tr key={s.subtema_id} style={{ borderTop: '1px solid var(--border)' }}>
                              <td style={{ padding: '6px' }}>
                                <span>{s.subtema_id}</span>
                                {s.evidencia_insuficiente && (
                                  <span className="muted" style={{ marginLeft: 6 }}>(pouca evidência)</span>
                                )}
                              </td>
                              <td style={{ textAlign: 'right', padding: '6px' }}>
                                {s.n} / {s.m}
                              </td>
                              <td style={{ textAlign: 'right', padding: '6px' }}>
                                {Math.round(s.q * 100)}% / {s.f !== null ? `${Math.round(s.f * 100)}%` : '—'}
                              </td>
                              <td style={{ textAlign: 'right', padding: '6px' }}>{s.c}</td>
                              <td style={{ textAlign: 'right', padding: '6px', fontWeight: 600 }}>
                                {s.inr_anterior !== null ? `${s.inr_anterior} → ` : 'novo → '}
                                {s.inr}
                                {s.delta_inr !== null && (
                                  <span
                                    style={{
                                      marginLeft: 6,
                                      color: s.delta_inr <= 0 ? 'var(--ok, #16a34a)' : 'var(--danger, #dc2626)',
                                    }}
                                  >
                                    ({s.delta_inr > 0 ? `+${s.delta_inr}` : s.delta_inr})
                                  </span>
                                )}
                              </td>
                              <td style={{ textAlign: 'right', padding: '6px' }}>{s.multiplicador_efetivo}×</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {snap.itens_auditoria.length > 0 && (
                    <div className="hrow wrap" style={{ gap: 6, marginTop: 8 }}>
                      <span className="t-small muted">Motivos:</span>
                      {Array.from(
                        snap.itens_auditoria.reduce((acc, it) => {
                          const chave = `${it.bloco}:${it.motivo}`;
                          acc.set(chave, (acc.get(chave) ?? 0) + 1);
                          return acc;
                        }, new Map<string, number>()),
                      ).map(([chave, qtd]) => (
                        <Pill key={chave} tone="neutral">
                          {chave} ({qtd})
                        </Pill>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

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
              <span className="t-small">Tipo de sugestão</span>
              <select
                className="inp"
                value={tipo}
                onChange={e => trocarTipo(e.target.value as TipoItemPlanner)}
              >
                <option value="tema">Tema da semana (lança 1º contato + RP1 ao arrastar)</option>
                <option value="aula">Videoaula</option>
                <option value="simulado">Simulado</option>
                <option value="flashcard">Baralho de flashcards</option>
                <option value="revisao_teorica">Revisão teórica</option>
                <option value="prova_integra">Prova na íntegra</option>
                <option value="estudo_livre">Estudo livre</option>
              </select>
            </label>

            {temCatalogo && (
              <div className="stack" style={{ gap: 8 }}>
                <div className="hrow" style={{ gap: 6 }}>
                  <Btn
                    type="button"
                    kind={modoOrigem === 'plataforma' ? 'p' : 'g'}
                    sm
                    onClick={() => setModoOrigem('plataforma')}
                  >
                    Da plataforma (acesso do aluno)
                  </Btn>
                  <Btn
                    type="button"
                    kind={modoOrigem === 'generico' ? 'p' : 'g'}
                    sm
                    onClick={() => {
                      setModoOrigem('generico');
                      setItemCatalogo(null);
                    }}
                  >
                    Item genérico (por fora)
                  </Btn>
                </div>

                {modoOrigem === 'plataforma' && (
                  <div
                    className="stack"
                    style={{
                      gap: 6,
                      padding: 10,
                      border: '1px solid var(--border)',
                      borderRadius: 10,
                      background: 'var(--bg-2, transparent)',
                    }}
                  >
                    <input
                      className="inp"
                      value={buscaCatalogo}
                      onChange={e => setBuscaCatalogo(e.target.value)}
                      placeholder="Buscar no conteúdo que o aluno tem acesso..."
                    />

                    {qCatalogo.isLoading ? (
                      <span className="t-small muted">Carregando conteúdos acessíveis ao aluno...</span>
                    ) : (qCatalogo.data ?? []).length === 0 ? (
                      <div className="hrow wrap" style={{ justifyContent: 'space-between', gap: 6 }}>
                        <span className="t-small muted">
                          Nenhum conteúdo encontrado para este filtro.
                        </span>
                        <Btn
                          type="button"
                          kind="g"
                          sm
                          onClick={() => {
                            setModoOrigem('generico');
                            setItemCatalogo(null);
                          }}
                        >
                          Adicionar genérico por fora
                        </Btn>
                      </div>
                    ) : (
                      <div
                        className="stack"
                        style={{
                          gap: 6,
                          maxHeight: 210,
                          overflowY: 'auto',
                          paddingRight: 2,
                        }}
                      >
                        {(qCatalogo.data ?? []).map(item => {
                          const selecionado = itemCatalogo?.id === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => selecionarDoCatalogo(item)}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 10,
                                textAlign: 'left',
                                width: '100%',
                                padding: '8px 10px',
                                borderRadius: 8,
                                border: selecionado
                                  ? '1.5px solid var(--brand, #0ea5e9)'
                                  : '1px solid var(--border)',
                                background: selecionado
                                  ? 'rgba(14, 165, 233, 0.08)'
                                  : 'transparent',
                                cursor: 'pointer',
                              }}
                            >
                              {item.thumbnail_url && (
                                <img
                                  src={item.thumbnail_url}
                                  alt={item.title}
                                  style={{
                                    width: 64,
                                    height: 36,
                                    objectFit: 'cover',
                                    borderRadius: 6,
                                    flexShrink: 0,
                                  }}
                                />
                              )}
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div
                                  className="t-small"
                                  style={{
                                    fontWeight: 600,
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                  }}
                                >
                                  {item.title}
                                </div>
                                <div
                                  className="t-small muted"
                                  style={{
                                    fontSize: 11,
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                  }}
                                >
                                  {item.subtitle}
                                  {item.duration_minutes ? ` · ${item.duration_minutes} min` : ''}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <label className="hrow" style={{ gap: 8, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={naBandejaSemanal}
                onChange={e => setNaBandejaSemanal(e.target.checked)}
              />
              <span className="t-small">
                Enviar para a bandeja superior da semana ({start}) sem dia fixo — o aluno arrasta para o dia em que estudar
              </span>
            </label>

            <label className="stack" style={{ gap: 4 }}>
              <span className="t-small">Título</span>
              <input
                className="inp"
                value={titulo}
                onChange={e => setTitulo(e.target.value)}
                placeholder="Ex.: Pré-eclâmpsia, Aula de IC, Simulado SES-PE ou Baralho de Cardio"
                maxLength={200}
                required
              />
            </label>

            <div className="hrow" style={{ gap: 8 }}>
              {!naBandejaSemanal && (
                <label className="stack" style={{ gap: 4, flex: 1 }}>
                  <span className="t-small">Dia fixo</span>
                  <input
                    className="inp"
                    type="date"
                    value={dataPrevista}
                    onChange={e => setDataPrevista(e.target.value)}
                    required
                  />
                </label>
              )}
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
