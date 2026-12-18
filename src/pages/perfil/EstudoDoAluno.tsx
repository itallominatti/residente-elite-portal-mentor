/* O que o aluno estudou na plataforma (simulados, caderno de erros, flashcards e foco), lido do servidor. */
import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { BookX, Layers, Timer, Trophy } from 'lucide-react';
import { Bar, Btn, Callout, Card, ErrorBox, Kv, Loading } from '@/components/ui';
import { FonteDosNumeros } from '@/pages/perfil/partes';
import ProvaDoAluno from '@/pages/perfil/ProvaDoAluno';
import RespostasDoAluno from '@/pages/perfil/RespostasDoAluno';
import { useEscopo } from '@/contexts/EscopoContext';
import {
  executarAcaoFlashcardsMentor,
  getEstudo,
  getFlashcardsAnalyticsAluno,
  getFragilidadesDoAluno,
} from '@/lib/api/acompanhamento';
import { dataCurta, haQuanto } from '@/lib/format';

export default function EstudoDoAluno({ alunoId }: { alunoId: string }) {
  const { somenteLeitura } = useEscopo();
  const q = useQuery({ queryKey: ['estudo', alunoId], queryFn: () => getEstudo(alunoId), staleTime: 60_000 });
  const qFrag = useQuery({
    queryKey: ['fragilidades', alunoId],
    queryFn: () => getFragilidadesDoAluno(alunoId, 30),
    staleTime: 60_000,
    retry: false,
  });
  const qFc = useQuery({
    queryKey: ['flashcards-analytics', alunoId],
    queryFn: () => getFlashcardsAnalyticsAluno(alunoId),
    staleTime: 60_000,
    retry: false,
  });
  const [temaFc, setTemaFc] = useState('');
  const [metaFc, setMetaFc] = useState(30);
  const [avisoFc, setAvisoFc] = useState<string | null>(null);
  const acaoFc = useMutation({
    mutationFn: executarAcaoFlashcardsMentor,
    onSuccess: (_res, vars) => {
      const rotulo =
        vars.action === 'recommend_theme'
          ? `Tema "${vars.theme_name}" recomendado nos flashcards do aluno.`
          : vars.action === 'set_daily_goal'
          ? `Meta diária de ${vars.daily_goal} flashcards registrada no planner.`
          : 'Baralho de reforço criado para o aluno!';
      setAvisoFc(rotulo);
      setTemaFc('');
    },
  });
  const [prova, setProva] = useState<string | null>(null);
  const abrirProva = (id: string) => { setProva(id); setTimeout(() => document.getElementById('prova-do-aluno')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 50); };
  if (q.isLoading) return <Card title="Estudo na plataforma"><Loading /></Card>;
  if (q.error) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />;
  const e = q.data;
  if (!e) return null;
  const { simulados: s, caderno_de_erros: c, flashcards: f, foco } = e;
  const maxMotivo = Math.max(1, ...c.por_motivo.map(x => x.total));
  return (
    <>
      {prova && <div id="prova-do-aluno"><ProvaDoAluno alunoId={alunoId} tentativaId={prova} fechar={() => setProva(null)} /></div>}
      <div className="cols">
        <div className="stack">
          <Card title="Simulados na plataforma" sub={`${s.total_finalizados} finalizado${s.total_finalizados === 1 ? '' : 's'}`} icon={Trophy}>
            {s.finalizados.length ? (
              <div className="tbl-wrap"><table className="tbl" aria-label="Simulados finalizados">
                <thead><tr><th>Simulado</th><th className="r">Nota</th><th className="r">Acertos</th><th className="r">Quando</th><th /></tr></thead>
                <tbody>{s.finalizados.map(x => <tr key={x.id}><td className="t-strong">{x.titulo}</td><td className="r num">{x.nota === null ? '—' : `${Math.round(x.nota)}%`}</td><td className="r num">{x.acertos} / {x.acertos + x.erros}</td><td className="r t-small muted">{dataCurta(x.finalizado_em)}</td><td className="r"><Btn kind="g" sm onClick={() => abrirProva(x.id)}>Ver prova</Btn></td></tr>)}</tbody>
              </table></div>
            ) : <p className="t-small muted">Nenhum simulado finalizado na plataforma.</p>}
            {s.parados.length > 0 && <Callout icon={Timer} tone="amber"><p className="t-small-strong">Simulado parado</p>{s.parados.map(p => <p key={p.id} className="t-small">{p.titulo}: começou {haQuanto(p.comecou_em)} e não terminou. <button type="button" className="link-btn" onClick={() => abrirProva(p.id)}>Ver o que respondeu</button></p>)}</Callout>}
            <FonteDosNumeros>Só simulados feitos na plataforma (modo prova). Simulados registrados à mão ficam em “Desempenho”.</FonteDosNumeros>
          </Card>
          <Card title="Caderno de erros" sub={`${c.total} no total · ${c.ultimos_30_dias} nos últimos 30 dias`} icon={BookX}>
            {c.total === 0 ? <p className="t-small muted">O aluno ainda não anotou erros.</p> : (
              <div className="stack-s">
                {c.por_motivo.map(x => <div key={x.motivo} className="stack-xs"><Kv k={x.rotulo} v={x.total} /><Bar p={(x.total / maxMotivo) * 100} tone="amber" h={5} /></div>)}
                {c.por_area.length > 0 && <><p className="t-small-strong" style={{ marginTop: 6 }}>Por área</p>{c.por_area.map(a => <Kv key={a.area ?? 'sem'} k={a.area ?? 'Sem área'} v={a.total} />)}</>}
              </div>
            )}
            <FonteDosNumeros>Só contagens. O texto das questões e as anotações do aluno não são exibidos ao mentor.</FonteDosNumeros>
          </Card>
          {qFrag.data && (
            <Card
              title="Fragilidades e evolução"
              sub="Critérios CE-04/CE-07 baseados no INR do Motor Adaptativo"
              icon={BookX}
            >
              <div className="grid2 keep">
                <div className="stat"><span className="t-label">Fragilidades ativas</span><span className={`t-num${qFrag.data.active_fragilities_count ? ' c-bad' : ' c-ok'}`}>{qFrag.data.active_fragilities_count}</span></div>
                <div className="stat"><span className="t-label">Reforço planejado</span><span className="t-num">{qFrag.data.planned_reinforcement_count}</span></div>
                <div className="stat"><span className="t-label">Aguardando RP</span><span className="t-num">{qFrag.data.awaiting_rp_count}</span></div>
                <div className="stat"><span className="t-label">Consolidadas</span><span className="t-num c-ok">{qFrag.data.consolidated_count}</span></div>
              </div>
              <Kv
                k="Acertos seguros (certeza declarada)"
                v={
                  qFrag.data.safe_correct_stats.safe_correct_pct !== null
                    ? `${qFrag.data.safe_correct_stats.safe_correct_pct}% (${qFrag.data.safe_correct_stats.certain_correct_count}/${qFrag.data.safe_correct_stats.classified_attempts_count} classificadas)`
                    : 'Sem tentativas classificadas'
                }
              />
              {qFrag.data.next_rp_reinforcements.length > 0 && (
                <div className="stack-xs" style={{ marginTop: 8 }}>
                  <p className="t-small-strong">Conteúdos prioritários</p>
                  {qFrag.data.next_rp_reinforcements.map(item => (
                    <Kv
                      key={`${item.theme}-${item.subtheme}`}
                      k={`${item.theme} · ${item.subtheme} (${item.area_name}, INR ${item.inr}, ${item.attempts_90d} q.)`}
                      v={item.rp_status === 'planejado' ? `${item.rp_label ?? 'RP'} · planejado` : 'Aguardando RP'}
                    />
                  ))}
                </div>
              )}
              <FonteDosNumeros>INR ≥ 45 com ≥ 5 primeiras tentativas em 90d = fragilidade ativa; INR &lt; 25 com ≥ 10 tentativas e ≥ 80% nas 10 inéditas = consolidado.</FonteDosNumeros>
            </Card>
          )}
        </div>
        <div className="stack">
          <Card title="Flashcards" icon={Layers}>
            <div className="grid2 keep">
              <div className="stat"><span className="t-label">Atrasados</span><span className={`t-num${f.atrasados ? ' c-bad' : ' c-ok'}`}>{f.atrasados}</span></div>
              <div className="stat"><span className="t-label">Para hoje</span><span className="t-num">{f.para_hoje}</span></div>
            </div>
            <Kv k="Cartões agendados" v={f.cartoes_agendados} />
            <Kv k="Sessões nos últimos 14 dias" v={f.sessoes_ultimos_14_dias} />
            <Kv k="Tempo de estudo na semana" v={`${f.minutos_na_semana} min`} />
            <Kv k="Última sessão" v={f.ultima_sessao_em ? haQuanto(f.ultima_sessao_em) : 'nunca'} />
            <Kv k="Avaliações em 30 dias" v={`${f.avaliacoes_ultimos_30_dias.facil} fáceis · ${f.avaliacoes_ultimos_30_dias.medio} médios · ${f.avaliacoes_ultimos_30_dias.dificil} difíceis`} />
            {qFc.data && (
              <>
                <Kv
                  k="Retenção FSRS (30d)"
                  v={qFc.data.retention_pct !== null ? `${qFc.data.retention_pct}%` : '—'}
                />
                <Kv
                  k="Acurácia observada (30d)"
                  v={qFc.data.observed_accuracy_pct !== null ? `${qFc.data.observed_accuracy_pct}%` : '—'}
                />
              </>
            )}
            {!somenteLeitura && (
              <div className="stack-xs" style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
                <p className="t-small-strong">Ações do mentor em Flashcards</p>
                <div className="hrow wrap" style={{ gap: 6 }}>
                  <span className="input" style={{ flex: 1, minWidth: 140 }}>
                    <input
                      value={temaFc}
                      onChange={e => setTemaFc(e.target.value)}
                      placeholder="Tema (ex.: Sepse, IAM)"
                    />
                  </span>
                  <Btn
                    kind="s"
                    sm
                    disabled={acaoFc.isPending || !temaFc.trim()}
                    onClick={() =>
                      acaoFc.mutate({
                        student_id: alunoId,
                        action: 'recommend_theme',
                        theme_name: temaFc.trim(),
                      })
                    }
                  >
                    Recomendar tema
                  </Btn>
                  <Btn
                    kind="s"
                    sm
                    disabled={acaoFc.isPending}
                    onClick={() =>
                      acaoFc.mutate({
                        student_id: alunoId,
                        action: 'create_reinforcement_deck',
                        theme_name: temaFc.trim() || undefined,
                      })
                    }
                  >
                    Criar reforço
                  </Btn>
                </div>
                <div className="hrow wrap" style={{ gap: 6 }}>
                  <span className="input" style={{ width: 90 }}>
                    <input
                      type="number"
                      min={5}
                      max={200}
                      value={metaFc}
                      onChange={e => setMetaFc(Number(e.target.value) || 30)}
                    />
                  </span>
                  <Btn
                    kind="g"
                    sm
                    disabled={acaoFc.isPending}
                    onClick={() =>
                      acaoFc.mutate({
                        student_id: alunoId,
                        action: 'set_daily_goal',
                        daily_goal: metaFc,
                      })
                    }
                  >
                    Definir meta diária
                  </Btn>
                </div>
                {avisoFc && <p className="t-small c-ok">{avisoFc}</p>}
                {acaoFc.error && <p className="t-small c-bad">{(acaoFc.error as Error).message}</p>}
              </div>
            )}
          </Card>
          <Card title="Rotinas de foco" icon={Timer}>
            {foco.rotinas.length ? foco.rotinas.map(r => <Kv key={r.nome} k={r.nome} v={`${r.minutos_de_foco} min foco · ${r.minutos_de_pausa} pausa · ${r.rodadas} rodadas`} />) : <p className="t-small muted">O aluno não criou rotinas de foco.</p>}
            {!foco.registra_sessoes && <FonteDosNumeros>A plataforma guarda as rotinas, não as sessões de foco: horas de foco não aparecem aqui.</FonteDosNumeros>}
          </Card>
        </div>
      </div>
      <RespostasDoAluno alunoId={alunoId} abrirProva={abrirProva} />
    </>
  );
}
