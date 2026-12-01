/**
 * Painel lateral com a evolução completa de um tema (acerto, questões, contatos,
 * estágio, cronologia, histórico e agendamentos) + ações de mentoria (reagendar
 * e sugerir questões), no contexto do calendário de revisões.
 */
import { useMemo } from 'react';
import { CalendarDays, CheckCircle2, Clock, RotateCcw, TrendingUp } from 'lucide-react';
import { Sheet } from '@/components/Sheet';
import { Bar, Btn, Pill, Stats, type Tom } from '@/components/ui';
import { LineChart } from '@/components/charts';
import type { Agendamento, TemaDaEvolucao } from '@/lib/api/revision';
import { diaDe, revisaoAtrasada, rotuloDaEtapa } from '@/lib/calendario';
import { dataCurta } from '@/lib/format';

export interface AlvoDoTema {
  id: string;
  nome: string;
  peso: string;
  categoria: string;
}

const tomDoPeso = (peso: string): Tom =>
  peso === 'A' ? 'bad' : peso === 'B' ? 'amber' : peso === 'D' ? 'ok' : 'neutral';

const tomDoAcerto = (acerto: number | null): Tom =>
  acerto == null ? 'muted' : acerto >= 70 ? 'ok' : acerto >= 50 ? 'amber' : 'bad';

export function DetalheDoTemaSheet({
  tema,
  stats,
  agendamentos,
  somenteLeitura,
  fechar,
  aoReagendar,
  valorSugestao,
  aoAlterarSugestao,
  aoSalvarSugestao,
  salvandoSugestaoId,
  avisoSugestao,
}: {
  tema: AlvoDoTema;
  stats?: TemaDaEvolucao;
  agendamentos: Agendamento[];
  somenteLeitura: boolean;
  fechar: () => void;
  aoReagendar: (ag: Agendamento) => void;
  valorSugestao: (ag: Agendamento) => string;
  aoAlterarSugestao: (scheduleId: string, valor: string) => void;
  aoSalvarSugestao: (ag: Agendamento) => void;
  salvandoSugestaoId: string | null;
  avisoSugestao?: string | null;
}) {
  const hoje = diaDe(new Date());
  const contatos = useMemo(
    () => [...(stats?.contacts ?? [])].sort((a, b) => a.contact_date.localeCompare(b.contact_date)),
    [stats],
  );
  const acerto = stats && stats.total_questions_done > 0 ? stats.overall_accuracy : null;
  const pendentes = agendamentos.filter(a => !a.completed);
  const proxima = pendentes[0] ?? null;
  const proximaAtrasada = proxima ? revisaoAtrasada(proxima, hoje) : false;

  return (
    <Sheet titulo={tema.nome} fechar={fechar} enviar="Fechar" aoEnviar={fechar}>
      <div className="stack-xs">
        <div className="hrow wrap">
          {tema.peso && <Pill tone={tomDoPeso(tema.peso)}>Peso {tema.peso}</Pill>}
          {tema.categoria && <span className="t-small muted">{tema.categoria}</span>}
        </div>
        <p className="t-small muted">
          Evolução completa do tema — os mesmos dados da aba Evolução, no contexto do calendário.
        </p>
      </div>

      <Stats items={[
        { label: 'Acerto geral', value: acerto != null ? `${Math.round(acerto)}%` : '—', tone: tomDoAcerto(acerto) },
        { label: 'Questões', value: stats ? `${stats.total_questions_correct}/${stats.total_questions_done}` : '—' },
        { label: 'Contatos', value: stats?.total_contacts ?? contatos.length },
        { label: 'Estágio atual', value: stats ? rotuloDaEtapa(stats.current_stage) : '—' },
      ]} />

      {acerto != null && <Bar p={acerto} tone={tomDoAcerto(acerto)} h={6} />}

      {proxima && (
        <div className={`rev-next${proximaAtrasada ? ' atrasada' : ''}`}>
          <span className="hrow">
            <CalendarDays size={15} aria-hidden />
            <span className="t-small">Próxima revisão · <b>{rotuloDaEtapa(proxima.stage)}</b></span>
          </span>
          <span className="t-small-strong">{dataCurta(proxima.scheduled_date)}</span>
        </div>
      )}

      {contatos.length >= 2 && (
        <div className="stack-xs">
          <span className="t-label hrow"><TrendingUp size={13} aria-hidden /> Cronologia de acerto</span>
          <LineChart
            labels={contatos.map(c => dataCurta(c.contact_date).slice(0, 5))}
            series={[{ name: 'Acerto', data: contatos.map(c => Math.round(c.accuracy_percentage)), tone: 'teal' }]}
            min={0}
            max={100}
            unit="%"
            label="Cronologia de acerto do tema"
          />
        </div>
      )}

      <div className="stack-s">
        <span className="t-label">Contatos / Revisões ({contatos.length})</span>
        {contatos.length === 0 ? (
          <p className="t-small muted">Nenhum contato registrado neste tema ainda.</p>
        ) : (
          <div className="stack-xs">
            {contatos.map(c => (
              <div key={c.id} className="tema-contato">
                <div className="hrow between wrap">
                  <div className="hrow">
                    <Pill tone="amber">{c.contact_type.toUpperCase()}</Pill>
                    <span className="t-small muted">{dataCurta(c.contact_date)}</span>
                  </div>
                  <div className="hrow">
                    <span className="t-small">{c.questions_correct}/{c.questions_done}</span>
                    <span className={`t-small-strong ${c.accuracy_percentage >= 70 ? 'c-ok' : c.accuracy_percentage >= 50 ? 'c-amber' : 'c-bad'}`}>
                      {Math.round(c.accuracy_percentage)}%
                    </span>
                  </div>
                </div>
                {c.notes && <p className="t-small muted" style={{ whiteSpace: 'pre-line', marginTop: 4 }}>{c.notes}</p>}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="stack-s">
        <span className="t-label">Agendamentos ({agendamentos.length})</span>
        {avisoSugestao && <p className="t-small c-ok" role="status">{avisoSugestao}</p>}
        {agendamentos.length === 0 ? (
          <p className="t-small muted">Nenhuma revisão agendada para este tema.</p>
        ) : (
          <div className="stack-xs">
            {agendamentos.map(ag => {
              const atrasado = !ag.completed && revisaoAtrasada(ag, hoje);
              const salvando = salvandoSugestaoId === ag.id;
              return (
                <div
                  key={ag.id}
                  className={`ag-box${ag.completed ? ' feita' : atrasado ? ' atrasada' : ' pendente'}`}
                >
                  <div className="hrow between wrap">
                    <div className="hrow">
                      {ag.completed
                        ? <CheckCircle2 size={15} className="c-ok" aria-hidden />
                        : <Clock size={15} className={atrasado ? 'c-bad' : 'c-amber'} aria-hidden />}
                      <span className="t-small-strong">{rotuloDaEtapa(ag.stage)}</span>
                      <span className="t-small muted">
                        {ag.completed
                          ? `Concluído ${dataCurta(ag.completed_at ?? ag.scheduled_date)}`
                          : dataCurta(ag.scheduled_date)}
                      </span>
                    </div>
                    <div className="hrow">
                      {(ag.rescheduled_count ?? 0) > 0 && <Pill tone="amber">{ag.rescheduled_count}x</Pill>}
                      {atrasado && <Pill tone="bad">Atrasado</Pill>}
                      {!ag.completed && !somenteLeitura && (
                        <Btn kind="s" sm icon={RotateCcw} onClick={() => aoReagendar(ag)}>
                          Reagendar
                        </Btn>
                      )}
                    </div>
                  </div>
                  <div className="hrow wrap" style={{ paddingLeft: 22 }}>
                    <span className="t-tiny muted">Sugestão de questões:</span>
                    <span className="input ag-sug-input">
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={500}
                        placeholder="ex: 30"
                        aria-label={`Sugestão de questões para ${rotuloDaEtapa(ag.stage)}`}
                        value={valorSugestao(ag)}
                        disabled={somenteLeitura || salvando}
                        onChange={e => aoAlterarSugestao(ag.id, e.target.value)}
                      />
                    </span>
                    {!somenteLeitura && (
                      <Btn
                        kind="a"
                        sm
                        disabled={salvando}
                        onClick={() => aoSalvarSugestao(ag)}
                      >
                        {salvando ? 'Salvando…' : 'Salvar'}
                      </Btn>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Sheet>
  );
}
