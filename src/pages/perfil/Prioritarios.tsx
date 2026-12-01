/**
 * Matriz completa de Temas Prioritários do aluno — mesma matriz de intervenção
 * tática do app do aluno e do admin-hub, com busca, filtro de categoria, KPIs,
 * alerta de base estatística insuficiente, dicas por nível e paginação.
 */
import { useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { CheckCircle2, ChevronLeft, ChevronRight, Info, Lightbulb, Search, ShieldCheck, Siren, Target } from 'lucide-react';
import { Bar, Btn, Callout, Card, ErrorBox, Loading, Pill, Stats, Tile, type Tom } from '@/components/ui';
import { MetricasPendentes } from '@/pages/perfil/partes';
import { useEvolucao, useMetricasLiberadas } from '@/hooks/useMetricas';
import {
  getTemasPrioritarios,
  type ChaveDePrioridade,
  type NivelDePrioridade,
  type TemaPrioritario,
} from '@/lib/api/revision';
import { rotuloDaEtapa } from '@/lib/calendario';
import { dataCurta } from '@/lib/format';

const ESTILO_NIVEL: Record<ChaveDePrioridade, { icone: typeof Siren; tom: Tom; classe: string }> = {
  critico: { icone: Siren, tom: 'bad', classe: 'prio-sec-critico' },
  prioritario: { icone: Target, tom: 'amber', classe: 'prio-sec-prioritario' },
  suporte_secundario: { icone: ShieldCheck, tom: 'blue', classe: 'prio-sec-suporte' },
};

const tomDoPeso = (peso?: string): Tom =>
  peso === 'A' ? 'bad' : peso === 'B' ? 'amber' : peso === 'D' ? 'ok' : 'neutral';

const PAGINAS_INICIAIS: Record<ChaveDePrioridade, number> = {
  critico: 1,
  prioritario: 1,
  suporte_secundario: 1,
};

export default function Prioritarios({ alunoId }: { alunoId: string }) {
  const liberado = useMetricasLiberadas();
  const [busca, setBusca] = useState('');
  const [buscaDebounced, setBuscaDebounced] = useState('');
  const [categoriaId, setCategoriaId] = useState('');
  const [paginas, setPaginas] = useState(PAGINAS_INICIAIS);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setBuscaDebounced(busca.trim());
      setPaginas(PAGINAS_INICIAIS);
    }, 300);
    return () => window.clearTimeout(t);
  }, [busca]);

  const ev = useEvolucao(alunoId);
  const categorias = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const t of ev.data?.temas ?? []) {
      if (t.category_id && t.category_name) mapa.set(t.category_id, t.category_name);
    }
    return [...mapa.entries()]
      .map(([id, nome]) => ({ id, nome }))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [ev.data?.temas]);

  const q = useQuery({
    queryKey: ['prioritarios-matriz', alunoId, buscaDebounced, categoriaId, paginas.critico, paginas.prioritario, paginas.suporte_secundario],
    queryFn: () => getTemasPrioritarios(alunoId, {
      name: buscaDebounced || undefined,
      category_id: categoriaId || undefined,
      critico_page: paginas.critico,
      prioritario_page: paginas.prioritario,
      suporte_secundario_page: paginas.suporte_secundario,
    }),
    enabled: liberado,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });

  if (!liberado) return <MetricasPendentes titulo="Temas prioritários" />;

  const dados = q.data;
  const totalPrioritarios = (dados?.summary.critico ?? 0) + (dados?.summary.prioritario ?? 0) + (dados?.summary.suporte_secundario ?? 0);
  const insuficientes = dados?.summary.total_insufficient_data ?? 0;
  const minQuestoes = dados?.summary.min_questions ?? 10;

  return (
    <div className="stack">
      <div className="stack-xs">
        <div className="hrow">
          <Siren size={18} className="c-teal" aria-hidden />
          <h2 className="t-title">Temas Prioritários</h2>
        </div>
        <p className="t-small muted">
          Temas críticos do aluno organizados por urgência de intervenção — mesma matriz que ele vê no app.
        </p>
      </div>

      <div className="hrow wrap">
        <span className="input grow" style={{ minWidth: 220 }}>
          <Search size={14} aria-hidden />
          <input
            type="search"
            value={busca}
            onChange={e => setBusca(e.target.value)}
            placeholder="Filtrar por nome do tema…"
            aria-label="Filtrar tema prioritário pelo nome"
          />
        </span>
        {categorias.length > 0 && (
          <span className="input" style={{ minWidth: 200 }}>
            <select
              aria-label="Filtrar por categoria"
              value={categoriaId}
              onChange={e => { setCategoriaId(e.target.value); setPaginas(PAGINAS_INICIAIS); }}
            >
              <option value="">Todas as categorias</option>
              {categorias.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </span>
        )}
      </div>

      {q.isLoading ? (
        <Card><Loading /></Card>
      ) : q.error ? (
        <ErrorBox error={q.error} onRetry={() => q.refetch()} />
      ) : dados && (
        <div className="stack" style={q.isFetching ? { opacity: 0.72, transition: 'opacity .15s' } : undefined}>
          <Stats items={[
            { label: 'Críticos', value: dados.summary.critico, tone: 'bad' },
            { label: 'Prioritários', value: dados.summary.prioritario, tone: 'amber' },
            { label: 'Suporte Secundário', value: dados.summary.suporte_secundario, tone: 'blue' },
            {
              label: 'Temas Avaliados',
              value: (
                <>
                  {dados.summary.total_evaluated}
                  {dados.summary.total_themes != null && <span className="t-small muted">/{dados.summary.total_themes}</span>}
                </>
              ),
            },
          ]} />

          {totalPrioritarios === 0 ? (
            <Card>
              <div className="empty">
                <Tile icon={CheckCircle2} tone="ok" size={48} />
                <h3 className="t-title">
                  {buscaDebounced || categoriaId
                    ? 'Nenhum tema prioritário com esses filtros'
                    : 'Nenhum tema exige intervenção agora'}
                </h3>
                <p className="t-small muted">
                  {buscaDebounced || categoriaId
                    ? 'Nenhum tema correspondente aos filtros aplicados precisa de intervenção no momento.'
                    : insuficientes > 0
                      ? `O aluno precisa responder pelo menos ${minQuestoes} questões por tema para que ele entre na análise. ${insuficientes} tema(s) ainda sem base estatística.`
                      : 'O desempenho do aluno está dentro da margem segura em todos os temas avaliados.'}
                </p>
              </div>
            </Card>
          ) : (
            <>
              {insuficientes > 0 && (
                <Callout icon={Info} tone="muted">
                  <p className="t-small">
                    {insuficientes} tema(s) ainda não têm {minQuestoes} questões respondidas e ficaram fora da análise.
                  </p>
                </Callout>
              )}

              {dados.levels.map(nivel => (
                <SecaoDeNivel
                  key={nivel.key}
                  nivel={nivel}
                  aoMudarPagina={(chave, pagina) => setPaginas(prev => ({ ...prev, [chave]: pagina }))}
                />
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function SecaoDeNivel({
  nivel,
  aoMudarPagina,
}: {
  nivel: NivelDePrioridade;
  aoMudarPagina: (chave: ChaveDePrioridade, pagina: number) => void;
}) {
  const estilo = ESTILO_NIVEL[nivel.key];
  const pagina = nivel.page ?? 1;
  const pageSize = nivel.page_size ?? 6;
  const totalPaginas = nivel.total_pages ?? 1;
  const inicio = nivel.count === 0 ? 0 : (pagina - 1) * pageSize + 1;
  const fim = Math.min(pagina * pageSize, nivel.count);

  return (
    <section className={`card prio-sec ${estilo.classe}`}>
      <div className="stack-s">
        <div className="hrow">
          <Tile icon={estilo.icone} tone={estilo.tom} size={36} />
          <div className="stack-xs grow">
            <div className="hrow">
              <h3 className="t-title">{nivel.title}</h3>
              <Pill tone={estilo.tom}>{nivel.count}</Pill>
            </div>
            {nivel.subtitle && <span className="t-label">{nivel.subtitle}</span>}
          </div>
        </div>

        {nivel.description && <p className="t-small muted">{nivel.description}</p>}

        {nivel.suggested_action && (
          <div className="prio-dica">
            <Lightbulb size={15} className="c-amber" aria-hidden style={{ flexShrink: 0, marginTop: 2 }} />
            <p className="t-small">{nivel.suggested_action}</p>
          </div>
        )}
      </div>

      {nivel.themes.length === 0 ? (
        <div className="hrow muted" style={{ padding: '8px 0' }}>
          <CheckCircle2 size={15} className="c-ok" aria-hidden />
          <span className="t-small">Nenhum tema neste nível.</span>
        </div>
      ) : (
        <>
          <div className="prio-grid">
            {nivel.themes.map(tema => (
              <CardDeTemaPrioritario key={tema.theme_id} tema={tema} tom={estilo.tom} />
            ))}
          </div>

          {totalPaginas > 1 && (
            <div className="hrow between wrap" style={{ marginTop: 4 }}>
              <span className="t-small muted">{inicio}–{fim} de {nivel.count}</span>
              <div className="hrow">
                <Btn
                  kind="s" sm icon={ChevronLeft} aria-label="Página anterior"
                  disabled={pagina <= 1}
                  onClick={() => aoMudarPagina(nivel.key, pagina - 1)}
                />
                <span className="t-small muted">{pagina} / {totalPaginas}</span>
                <Btn
                  kind="s" sm icon={ChevronRight} aria-label="Próxima página"
                  disabled={pagina >= totalPaginas}
                  onClick={() => aoMudarPagina(nivel.key, pagina + 1)}
                />
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function CardDeTemaPrioritario({ tema, tom }: { tema: TemaPrioritario; tom: Tom }) {
  const estagio = tema.current_stage === 'sem_agendamento'
    ? 'Sem agendamento'
    : tema.current_stage ? rotuloDaEtapa(tema.current_stage) : null;
  const acertos = tema.total_questions_correct != null
    ? `${tema.total_questions_correct}/${tema.total_questions_done} questões`
    : `${tema.total_questions_done} questões`;

  return (
    <div className="prio-card">
      <div className="hrow between" style={{ alignItems: 'flex-start' }}>
        <div className="stack-xs grow" style={{ minWidth: 0 }}>
          <span className="t-strong trunc">{tema.theme_name}</span>
          <span className="t-small muted trunc">{tema.category_name}</span>
        </div>
        {tema.theme_weight && <Pill tone={tomDoPeso(tema.theme_weight)}>Peso {tema.theme_weight}</Pill>}
      </div>

      <div className="stack-xs">
        <div className="hrow between">
          <span className="t-small muted">Acerto</span>
          <span className="t-small-strong">{Math.round(tema.overall_accuracy)}%</span>
        </div>
        <Bar p={tema.overall_accuracy} tone={tom} h={6} />
      </div>

      <div className="hrow wrap t-tiny muted" style={{ gap: 6 }}>
        <span>{acertos}</span>
        {estagio && <><span aria-hidden>·</span><span>{estagio}</span></>}
        {tema.next_scheduled_date && (
          <><span aria-hidden>·</span><span>Próxima: {dataCurta(tema.next_scheduled_date)}</span></>
        )}
      </div>
    </div>
  );
}
