/**
 * Aba Calendário do perfil do mentorando (paridade com o admin-hub):
 * - Busca única + filtros de status (Todas / Pendentes / Atrasadas / Concluídas)
 * - Grade paginada de Temas de Estudo (com progresso, status das revisões e clique para abrir o detalhe completo)
 * - Calendário mensal interativo (Agendada / Concluída / Atrasada + anel de isoladas/simulados)
 * - Lista de Revisões ao lado com Reagendar e Sugestão de questões inline
 * - Drawer lateral com a evolução completa do tema (DetalheDoTemaSheet)
 */
import { useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight,
  Clock, Info, RotateCcw, Search, X, XCircle,
} from 'lucide-react';
import { Bar, Btn, Callout, Card, Chev, ErrorBox, Loading, Pill, type Tom } from '@/components/ui';
import { Sheet } from '@/components/Sheet';
import { DetalheDoTemaSheet, type AlvoDoTema } from '@/components/DetalheDoTemaSheet';
import { MetricasPendentes } from '@/pages/perfil/partes';
import { useEscopo } from '@/contexts/EscopoContext';
import { useEvolucao, useMetricasLiberadas } from '@/hooks/useMetricas';
import { remarcarRevisao } from '@/lib/api/acompanhamento';
import {
  definirSugestaoDeQuestoes,
  getAgendamentos,
  getItensDoCalendario,
  getTemasDoAluno,
  type Agendamento,
  type TemaDaEvolucao,
} from '@/lib/api/revision';
import { diaDe, doCampoSP, paraCampoSP, revisaoAtrasada, rotuloDaEtapa } from '@/lib/calendario';
import {
  agruparAgendamentosPorTema,
  classificarDias,
  deslocarMes,
  diasDoMes,
  filtrarAgendamentos,
  horaDoItem,
  intervaloDoMes,
  rotuloDoMes,
  type FiltroStatusRevisao,
} from '@/lib/revisaoCalendario';
import { dataCurta, dataHora } from '@/lib/format';

const DIAS_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const tomDoPeso = (peso: string): Tom =>
  peso === 'A' ? 'bad' : peso === 'B' ? 'amber' : peso === 'D' ? 'ok' : 'neutral';

const tomDoAcerto = (acerto: number): Tom =>
  acerto >= 70 ? 'ok' : acerto >= 50 ? 'amber' : 'bad';

export default function CalendarioRevisoes({ alunoId }: { alunoId: string }) {
  const liberado = useMetricasLiberadas();
  const { somenteLeitura } = useEscopo();
  const qc = useQueryClient();

  const hoje = diaDe(new Date());
  const [anoHoje, mesHoje] = hoje.split('-').map(Number);

  // Filtros
  const [busca, setBusca] = useState('');
  const [buscaDebounced, setBuscaDebounced] = useState('');
  const [status, setStatus] = useState<FiltroStatusRevisao>('todas');
  const [categoriaId, setCategoriaId] = useState('');
  const [peso, setPeso] = useState('');
  const [paginaTemas, setPaginaTemas] = useState(1);

  // Calendário mensal
  const [mesVisivel, setMesVisivel] = useState({ ano: anoHoje || 2026, mes: mesHoje || 1 });
  const [diaSelecionado, setDiaSelecionado] = useState<string | null>(null);

  // Drawer de detalhe do tema + reagendamento + rascunhos de sugestão
  const [temaAberto, setTemaAberto] = useState<AlvoDoTema | null>(null);
  const [reagendarAlvo, setReagendarAlvo] = useState<Agendamento | null>(null);
  const [novaData, setNovaData] = useState('');
  const [rascunhosSugestao, setRascunhosSugestao] = useState<Record<string, string>>({});
  const [salvandoSugestaoId, setSalvandoSugestaoId] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ tom: 'ok' | 'amber' | 'bad'; texto: string } | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setBuscaDebounced(busca.trim());
      setPaginaTemas(1);
    }, 300);
    return () => window.clearTimeout(t);
  }, [busca]);

  const ev = useEvolucao(alunoId);
  const qAgendamentos = useQuery({
    queryKey: ['agendamentos-todos', alunoId],
    queryFn: () => getAgendamentos(alunoId, false),
    enabled: liberado,
    staleTime: 60_000,
  });
  const qTemas = useQuery({
    queryKey: ['temas-aluno', alunoId, paginaTemas, buscaDebounced, categoriaId, peso],
    queryFn: () => getTemasDoAluno(alunoId, {
      page: paginaTemas,
      page_size: 10,
      name: buscaDebounced || undefined,
      category_id: categoriaId || undefined,
      weight: peso || undefined,
    }),
    enabled: liberado,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });

  const { start: inicioMes, end: fimMes } = useMemo(
    () => intervaloDoMes(mesVisivel.ano, mesVisivel.mes),
    [mesVisivel.ano, mesVisivel.mes],
  );
  const qItensMes = useQuery({
    queryKey: ['calendario-mes', alunoId, inicioMes, fimMes],
    queryFn: () => getItensDoCalendario(alunoId, inicioMes, fimMes),
    enabled: liberado,
    staleTime: 60_000,
  });

  const salvarSugestaoMut = useMutation({
    mutationFn: (v: { id: string; valor: number | null }) => definirSugestaoDeQuestoes(v.id, v.valor),
    onMutate: v => setSalvandoSugestaoId(v.id),
    onSuccess: (_r, v) => {
      qc.invalidateQueries({ queryKey: ['agendamentos-todos', alunoId] });
      qc.invalidateQueries({ queryKey: ['agendamentos', alunoId] });
      qc.invalidateQueries({ queryKey: ['revisoes'] });
      setAviso({
        tom: 'ok',
        texto: v.valor === null ? 'Sugestão de questões removida.' : `Sugestão de ${v.valor} questões salva.`,
      });
    },
    onError: e => setAviso({ tom: 'bad', texto: (e as Error).message }),
    onSettled: () => setSalvandoSugestaoId(null),
  });

  const remarcarMut = useMutation({
    mutationFn: (v: { id: string; para: string }) => remarcarRevisao(v.id, v.para),
    onSuccess: r => {
      qc.invalidateQueries({ queryKey: ['agendamentos-todos', alunoId] });
      qc.invalidateQueries({ queryKey: ['agendamentos', alunoId] });
      qc.invalidateQueries({ queryKey: ['revisoes'] });
      setReagendarAlvo(null);
      setAviso(r.no_mesmo_dia > 0
        ? { tom: 'amber', texto: `Remarcada para ${dataCurta(r.scheduled_date)}. O aluno agora tem ${r.no_mesmo_dia} outra${r.no_mesmo_dia > 1 ? 's revisões' : ' revisão'} nesse dia.` }
        : { tom: 'ok', texto: `Revisão de ${r.theme_name} remarcada para ${dataHora(r.scheduled_date)}.` });
    },
    onError: e => setAviso({ tom: 'bad', texto: (e as Error).message }),
  });

  // Mapas auxiliares
  const mapaEvolucao = useMemo(() => {
    const m = new Map<string, TemaDaEvolucao>();
    for (const t of ev.data?.temas ?? []) m.set(t.theme_id, t);
    return m;
  }, [ev.data?.temas]);

  const categorias = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const t of ev.data?.temas ?? []) {
      if (t.category_id && t.category_name) mapa.set(t.category_id, t.category_name);
    }
    return [...mapa.entries()]
      .map(([id, nome]) => ({ id, nome }))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [ev.data?.temas]);

  const nomeDaCategoria = (catId: string, fallback?: string | null) =>
    categorias.find(c => c.id === catId)?.nome ?? fallback ?? '';

  const todosAgendamentos = useMemo(() => qAgendamentos.data ?? [], [qAgendamentos.data]);
  const agendamentosPorTema = useMemo(() => agruparAgendamentosPorTema(todosAgendamentos), [todosAgendamentos]);

  // Agendamentos filtrados só pela busca (alimentam os marcadores do calendário e os contadores dos chips)
  const agendamentosDaBusca = useMemo(
    () => filtrarAgendamentos(todosAgendamentos, { busca: buscaDebounced, status: 'todas', dataSelecionada: null, hoje }),
    [todosAgendamentos, buscaDebounced, hoje],
  );
  const contadoresStatus = useMemo(() => {
    let pendentes = 0, atrasadas = 0, concluidas = 0;
    for (const a of agendamentosDaBusca) {
      if (a.completed) concluidas++;
      else {
        pendentes++;
        if (revisaoAtrasada(a, hoje)) atrasadas++;
      }
    }
    return { todas: agendamentosDaBusca.length, pendentes, atrasadas, concluidas };
  }, [agendamentosDaBusca, hoje]);

  const agendamentosVisiveis = useMemo(
    () => filtrarAgendamentos(todosAgendamentos, { busca: buscaDebounced, status, dataSelecionada: diaSelecionado, hoje }),
    [todosAgendamentos, buscaDebounced, status, diaSelecionado, hoje],
  );

  const itensMes = useMemo(() => qItensMes.data?.items ?? [], [qItensMes.data?.items]);
  const marcacoes = useMemo(
    () => classificarDias(agendamentosDaBusca, itensMes, hoje),
    [agendamentosDaBusca, itensMes, hoje],
  );
  const celulasMes = useMemo(() => diasDoMes(mesVisivel.ano, mesVisivel.mes), [mesVisivel.ano, mesVisivel.mes]);
  const itensDoDia = useMemo(
    () => (diaSelecionado ? itensMes.filter(i => i.date === diaSelecionado) : []),
    [itensMes, diaSelecionado],
  );

  const temFiltros = Boolean(busca || status !== 'todas' || categoriaId || peso || diaSelecionado);
  const limparFiltros = () => {
    setBusca('');
    setBuscaDebounced('');
    setStatus('todas');
    setCategoriaId('');
    setPeso('');
    setPaginaTemas(1);
    setDiaSelecionado(null);
  };

  const valorSugestao = (ag: Agendamento) =>
    rascunhosSugestao[ag.id] !== undefined
      ? rascunhosSugestao[ag.id]!
      : ag.suggested_questions != null ? String(ag.suggested_questions) : '';

  const alterarSugestao = (id: string, valor: string) =>
    setRascunhosSugestao(prev => ({ ...prev, [id]: valor }));

  const salvarSugestao = (ag: Agendamento) => {
    const bruto = valorSugestao(ag).trim();
    if (bruto === '') {
      salvarSugestaoMut.mutate({ id: ag.id, valor: null });
      return;
    }
    const n = Number(bruto);
    if (!Number.isInteger(n) || n < 0 || n > 500) {
      setAviso({ tom: 'bad', texto: 'Informe um número inteiro entre 0 e 500 para a sugestão de questões.' });
      return;
    }
    salvarSugestaoMut.mutate({ id: ag.id, valor: n });
  };

  const abrirReagendar = (ag: Agendamento) => {
    setReagendarAlvo(ag);
    setNovaData(paraCampoSP(ag.scheduled_date));
    remarcarMut.reset();
  };

  const abrirTemaPorAgendamento = (ag: Agendamento) => {
    const st = ag.theme_id ? mapaEvolucao.get(ag.theme_id) : undefined;
    setTemaAberto({
      id: ag.theme_id || ag.theme_name,
      nome: ag.theme_name,
      peso: st?.theme_weight ?? '',
      categoria: st?.category_name ?? ag.category_name ?? '',
    });
  };

  if (!liberado) return <MetricasPendentes titulo="Calendário de revisões" />;
  if (qAgendamentos.isLoading && qTemas.isLoading) return <Card><Loading /></Card>;
  const erroGeral = qAgendamentos.error ?? qTemas.error;
  if (erroGeral) return <ErrorBox error={erroGeral} onRetry={() => { qAgendamentos.refetch(); qTemas.refetch(); }} />;

  const temas = qTemas.data?.data ?? [];
  const metaTemas = qTemas.data?.meta;

  return (
    <div className="stack">
      {/* Busca única + filtros de status */}
      <Card>
        <div className="stack-s">
          <span className="input">
            <Search size={15} aria-hidden />
            <input
              type="search"
              value={busca}
              onChange={e => setBusca(e.target.value)}
              placeholder="Buscar tema ou revisão pelo nome do tema…"
              aria-label="Buscar tema ou revisão"
            />
            {busca && (
              <button type="button" className="ibtn plain" aria-label="Limpar busca" onClick={() => setBusca('')}>
                <X size={14} aria-hidden />
              </button>
            )}
          </span>

          <div className="hrow wrap between">
            <div className="chips" role="group" aria-label="Filtrar revisões por status">
              {([
                ['todas', 'Todas', contadoresStatus.todas],
                ['pendentes', 'Pendentes', contadoresStatus.pendentes],
                ['atrasadas', 'Atrasadas', contadoresStatus.atrasadas],
                ['concluidas', 'Concluídas', contadoresStatus.concluidas],
              ] as [FiltroStatusRevisao, string, number][]).map(([k, rot, n]) => (
                <button
                  key={k} type="button"
                  className={`chip${status === k ? ' on' : ''}`}
                  aria-pressed={status === k}
                  onClick={() => setStatus(k)}
                >
                  {rot}<span className="n">{n}</span>
                </button>
              ))}
            </div>
            {temFiltros && (
              <Btn kind="g" sm icon={XCircle} onClick={limparFiltros}>Limpar filtros</Btn>
            )}
          </div>
        </div>
      </Card>

      {aviso && (
        <Callout icon={Info} tone={aviso.tom}>
          <p className="t-small" role="status">{aviso.texto}</p>
        </Callout>
      )}

      {/* Temas de Estudo paginados */}
      <Card
        title={`Temas de Estudo (${metaTemas?.count ?? temas.length})`}
        sub="Clique em um tema para ver a evolução completa e suas revisões."
        icon={BookOpen}
        right={(
          <div className="hrow wrap">
            {categorias.length > 0 && (
              <span className="input" style={{ minWidth: 165 }}>
                <select
                  aria-label="Filtrar temas por categoria"
                  value={categoriaId}
                  onChange={e => { setCategoriaId(e.target.value); setPaginaTemas(1); }}
                >
                  <option value="">Todas as categorias</option>
                  {categorias.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
              </span>
            )}
            <span className="input" style={{ minWidth: 120 }}>
              <select
                aria-label="Filtrar temas por peso"
                value={peso}
                onChange={e => { setPeso(e.target.value); setPaginaTemas(1); }}
              >
                <option value="">Todos os pesos</option>
                <option value="A">Peso A</option>
                <option value="B">Peso B</option>
                <option value="C">Peso C</option>
                <option value="D">Peso D</option>
              </select>
            </span>
          </div>
        )}
      >
        {qTemas.isLoading ? (
          <Loading />
        ) : temas.length === 0 ? (
          <p className="t-small muted">Nenhum tema encontrado.</p>
        ) : (
          <div className="stack-s" style={qTemas.isFetching ? { opacity: 0.72, transition: 'opacity .15s' } : undefined}>
            <div className="temas-grid">
              {temas.map(t => {
                const st = mapaEvolucao.get(t.id);
                const temDados = !!st && st.total_questions_done > 0;
                const agsTema = agendamentosPorTema.get(t.id) ?? [];
                const prox = agsTema.find(a => !a.completed);
                const proxAtrasada = prox ? revisaoAtrasada(prox, hoje) : false;
                const concluidasTema = agsTema.filter(a => a.completed).length;
                const catNome = st?.category_name || nomeDaCategoria(t.category_id);

                return (
                  <button
                    key={t.id}
                    type="button"
                    className="tema-box"
                    onClick={() => setTemaAberto({ id: t.id, nome: t.name, peso: t.weight, categoria: catNome })}
                  >
                    <div className="hrow" style={{ width: '100%' }}>
                      <Pill tone={tomDoPeso(t.weight)}>Peso {t.weight}</Pill>
                      <div className="stack-xs grow" style={{ minWidth: 0 }}>
                        <span className="t-strong trunc">{t.name}</span>
                        <span className="t-tiny muted trunc">{catNome || '—'}</span>
                        {temDados && <Bar p={st.overall_accuracy} tone={tomDoAcerto(st.overall_accuracy)} h={5} />}
                      </div>
                      <div className="stack-xs" style={{ textAlign: 'right', flexShrink: 0 }}>
                        {temDados ? (
                          <>
                            <span className={`t-small-strong c-${tomDoAcerto(st.overall_accuracy)}`}>
                              {Math.round(st.overall_accuracy)}%
                            </span>
                            <span className="t-tiny muted">{st.total_questions_correct}/{st.total_questions_done}</span>
                          </>
                        ) : (
                          <span className="t-tiny muted">Sem dados</span>
                        )}
                      </div>
                      <Chev />
                    </div>

                    <div className="hrow between t-tiny muted" style={{ width: '100%' }}>
                      <span className="hrow" style={{ gap: 5 }}>
                        <CalendarDays size={12} aria-hidden />
                        {prox ? (
                          <span className={proxAtrasada ? 'c-bad' : undefined}>
                            {rotuloDaEtapa(prox.stage)} · {dataCurta(prox.scheduled_date)}{proxAtrasada ? ' · atrasada' : ''}
                          </span>
                        ) : agsTema.length > 0 ? (
                          <span className="c-ok">Todas as revisões concluídas</span>
                        ) : (
                          <span>Sem revisão agendada</span>
                        )}
                      </span>
                      {agsTema.length > 0 && (
                        <span>{concluidasTema}/{agsTema.length} revisões</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {metaTemas && metaTemas.total_pages > 1 && (
              <div className="hrow between wrap" style={{ paddingTop: 4 }}>
                <span className="t-small muted">
                  Página {metaTemas.page} de {metaTemas.total_pages} ({metaTemas.count} temas)
                </span>
                <div className="hrow">
                  <Btn kind="s" sm disabled={!metaTemas.has_previous} onClick={() => setPaginaTemas(p => Math.max(1, p - 1))}>
                    Anterior
                  </Btn>
                  <Btn kind="s" sm disabled={!metaTemas.has_next} onClick={() => setPaginaTemas(p => p + 1)}>
                    Próxima
                  </Btn>
                </div>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Calendário mensal + Lista de Revisões */}
      <div className="cols">
        <Card title="Calendário de Revisões" icon={CalendarDays}>
          <div className="cal-mes">
            <div className="hrow between">
              <Btn
                kind="g" sm icon={ChevronLeft} aria-label="Mês anterior"
                onClick={() => setMesVisivel(m => deslocarMes(m.ano, m.mes, -1))}
              />
              <span className="t-strong">{rotuloDoMes(mesVisivel.ano, mesVisivel.mes)}</span>
              <Btn
                kind="g" sm icon={ChevronRight} aria-label="Próximo mês"
                onClick={() => setMesVisivel(m => deslocarMes(m.ano, m.mes, 1))}
              />
            </div>

            <div className="cal-mes-head">
              {DIAS_SEMANA.map(d => <span key={d} className="t-tiny muted">{d}</span>)}
            </div>

            <div className="cal-mes-grid">
              {celulasMes.map(c => {
                const m = marcacoes[c.dia];
                const estado = m?.atrasada ? 'atrasada' : m?.concluida ? 'concluida' : m?.agendada ? 'agendada' : '';
                const sel = diaSelecionado === c.dia;
                return (
                  <button
                    key={c.dia}
                    type="button"
                    className={`cal-mes-dia${c.foraDoMes ? ' fora' : ''}${estado ? ` ${estado}` : ''}${m?.comItens ? ' com-itens' : ''}${sel ? ' sel' : ''}${c.dia === hoje ? ' hoje' : ''}`}
                    aria-pressed={sel}
                    onClick={() => setDiaSelecionado(prev => (prev === c.dia ? null : c.dia))}
                  >
                    {c.numero}
                  </button>
                );
              })}
            </div>

            <div className="cal-mes-legenda t-tiny muted">
              <span><i className="leg agendada" /> Agendada</span>
              <span><i className="leg concluida" /> Concluída</span>
              <span><i className="leg atrasada" /> Atrasada</span>
              <span><i className="leg itens" /> Isolada ou simulado registrado</span>
            </div>
          </div>
        </Card>

        <Card
          title={diaSelecionado ? `Revisões em ${dataCurta(`${diaSelecionado}T12:00:00-03:00`)}` : 'Revisões'}
          sub={`${agendamentosVisiveis.length} de ${todosAgendamentos.length} revisões`}
          right={diaSelecionado ? (
            <Btn kind="g" sm icon={X} onClick={() => setDiaSelecionado(null)}>Ver todas</Btn>
          ) : undefined}
        >
          <div className="rev-lista-scroll">
            {agendamentosVisiveis.length === 0 ? (
              <p className="t-small muted" style={{ textAlign: 'center', padding: '20px 0' }}>
                {diaSelecionado
                  ? 'Nenhuma revisão nesta data com os filtros aplicados.'
                  : 'Nenhuma revisão encontrada.'}
              </p>
            ) : (
              <div className="stack-xs">
                {agendamentosVisiveis.map(ag => {
                  const atrasado = !ag.completed && revisaoAtrasada(ag, hoje);
                  const st = ag.theme_id ? mapaEvolucao.get(ag.theme_id) : undefined;
                  const salvando = salvandoSugestaoId === ag.id;
                  return (
                    <div
                      key={ag.id}
                      className={`ag-box${ag.completed ? ' feita' : atrasado ? ' atrasada' : ' pendente'}`}
                    >
                      <div className="hrow between wrap">
                        <button
                          type="button"
                          className="ag-tema-btn"
                          onClick={() => abrirTemaPorAgendamento(ag)}
                          title="Ver evolução do tema"
                        >
                          {ag.completed
                            ? <CheckCircle2 size={15} className="c-ok" aria-hidden style={{ flexShrink: 0 }} />
                            : <Clock size={15} className={atrasado ? 'c-bad' : 'c-amber'} aria-hidden style={{ flexShrink: 0 }} />}
                          <span className="stack-xs" style={{ minWidth: 0 }}>
                            <span className="t-small-strong trunc">{ag.theme_name}</span>
                            <span className="hrow t-tiny muted">
                              <Pill tone="neutral">{rotuloDaEtapa(ag.stage)}</Pill>
                              <span>
                                {ag.completed
                                  ? `Concluído ${dataCurta(ag.completed_at ?? ag.scheduled_date)}`
                                  : dataCurta(ag.scheduled_date)}
                              </span>
                            </span>
                          </span>
                        </button>

                        <div className="hrow">
                          {(ag.rescheduled_count ?? 0) > 0 && <Pill tone="amber">{ag.rescheduled_count}x</Pill>}
                          {atrasado && <Pill tone="bad">Atrasado</Pill>}
                          {!ag.completed && !somenteLeitura && (
                            <Btn kind="s" sm icon={RotateCcw} onClick={() => abrirReagendar(ag)}>
                              Reagendar
                            </Btn>
                          )}
                        </div>
                      </div>

                      {st && (
                        <div className="hrow wrap t-tiny" style={{ paddingLeft: 22 }}>
                          {st.theme_weight && <Pill tone={tomDoPeso(st.theme_weight)}>Peso {st.theme_weight}</Pill>}
                          <span className="muted">{st.total_questions_correct}/{st.total_questions_done} questões</span>
                          <span className={`t-small-strong c-${tomDoAcerto(st.overall_accuracy)}`}>
                            {Math.round(st.overall_accuracy)}% de acerto
                          </span>
                        </div>
                      )}

                      <div className="hrow wrap" style={{ paddingLeft: 22 }}>
                        <span className="t-tiny muted">Sugestão de questões:</span>
                        <span className="input ag-sug-input">
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={500}
                            placeholder="ex: 30"
                            aria-label={`Sugestão de questões para ${ag.theme_name}`}
                            value={valorSugestao(ag)}
                            disabled={somenteLeitura || salvando}
                            onChange={e => alterarSugestao(ag.id, e.target.value)}
                          />
                        </span>
                        {!somenteLeitura && (
                          <Btn kind="a" sm disabled={salvando} onClick={() => salvarSugestao(ag)}>
                            {salvando ? 'Salvando…' : 'Salvar'}
                          </Btn>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {itensDoDia.length > 0 && (
              <div className="stack-xs" style={{ marginTop: 14 }}>
                <span className="t-label">Isoladas e simulados registrados</span>
                {itensDoDia.map(item => (
                  <div key={`${item.kind}-${item.id}`} className="ag-box isolada">
                    <div className="hrow between wrap">
                      <div className="hrow" style={{ minWidth: 0 }}>
                        <Pill tone="violet">
                          {item.kind === 'isolated_revision' ? 'Isolada' : 'Simulado registrado'}
                        </Pill>
                        <span className="t-small-strong trunc">{item.title}</span>
                      </div>
                      {horaDoItem(item.occurred_at) && (
                        <span className="t-tiny muted">{horaDoItem(item.occurred_at)}</span>
                      )}
                    </div>
                    <div className="hrow wrap t-tiny muted">
                      <span>{item.questions_total} {item.questions_total === 1 ? 'questão' : 'questões'}</span>
                      <span aria-hidden>·</span>
                      <span className={`t-small-strong c-${tomDoAcerto(item.accuracy_percentage)}`}>
                        {Math.round(item.accuracy_percentage)}%
                      </span>
                      {item.category_name && <><span aria-hidden>·</span><span>{item.category_name}</span></>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Drawer lateral com evolução completa do tema */}
      {temaAberto && (
        <DetalheDoTemaSheet
          tema={temaAberto}
          stats={mapaEvolucao.get(temaAberto.id)}
          agendamentos={agendamentosPorTema.get(temaAberto.id) ?? []}
          somenteLeitura={somenteLeitura}
          fechar={() => setTemaAberto(null)}
          aoReagendar={abrirReagendar}
          valorSugestao={valorSugestao}
          aoAlterarSugestao={alterarSugestao}
          aoSalvarSugestao={salvarSugestao}
          salvandoSugestaoId={salvandoSugestaoId}
          avisoSugestao={aviso?.tom === 'ok' ? aviso.texto : null}
        />
      )}

      {/* Modal de reagendamento */}
      {reagendarAlvo && (
        <Sheet
          titulo={`Reagendar: ${reagendarAlvo.theme_name}`}
          fechar={() => { setReagendarAlvo(null); remarcarMut.reset(); }}
          enviar="Confirmar nova data"
          enviando={remarcarMut.isPending}
          desabilitado={!doCampoSP(novaData)}
          erro={remarcarMut.error}
          aoEnviar={() => {
            const iso = doCampoSP(novaData);
            if (iso) remarcarMut.mutate({ id: reagendarAlvo.id, para: iso });
          }}
        >
          <p className="t-small muted">
            {rotuloDaEtapa(reagendarAlvo.stage)} · atualmente em <b>{dataCurta(reagendarAlvo.scheduled_date)}</b>.
          </p>
          <label className="field">
            <span className="t-small-strong">Nova data da revisão</span>
            <span className="input">
              <input type="datetime-local" value={novaData} onChange={e => setNovaData(e.target.value)} />
            </span>
            <span className="t-small muted">
              O aluno verá a nova data na agenda dele. Remarcar aqui não conta como adiamento do aluno.
            </span>
          </label>
        </Sheet>
      )}
    </div>
  );
}
