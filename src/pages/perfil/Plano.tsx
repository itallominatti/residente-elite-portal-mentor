import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ClipboardList, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import { Bar, Btn, Card, Empty, ErrorBox, Loading, Pill } from '@/components/ui';
import { Sheet } from '@/components/Sheet';
import { MetaSemanal } from '@/pages/perfil/partes';
import { useAuth } from '@/contexts/AuthContext';
import { useEscopo } from '@/contexts/EscopoContext';
import {
  atualizarConfigMentoria,
  atualizarObjetivo,
  criarObjetivo,
  excluirObjetivo,
  getConfigMentoria,
  listarObjetivos,
  type FiltrosPoolMentoria,
  type Objetivo,
} from '@/lib/api/acompanhamento';
import { FEATURES } from '@/config';
import { diaSP } from '@/lib/format';

export default function Plano({ alunoId }: { alunoId: string }) {
  const { somenteLeitura } = useEscopo();
  return (
    <div className="cols">
      <div className="stack">
        {FEATURES.acompanhamento
          ? <Objetivos alunoId={alunoId} />
          : <Card title="Plano combinado" icon={ClipboardList} iconTone="muted"><p className="t-small muted">Objetivos com prazo e a pauta dos contatos aparecem aqui quando a versão do servidor com contatos, anotações e plano estiver publicada e a chave de função ligada. A meta semanal ao lado já funciona: é o que o aluno vê no painel dele.</p></Card>}
      </div>
      <div className="stack">
        <MetaSemanal alunoId={alunoId} somenteLeitura={somenteLeitura} />
        <ConfiguracoesMentoriaCard alunoId={alunoId} somenteLeitura={somenteLeitura} />
      </div>
    </div>
  );
}

function ConfiguracoesMentoriaCard({ alunoId, somenteLeitura }: { alunoId: string; somenteLeitura: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['mentoring-config', alunoId],
    queryFn: () => getConfigMentoria(alunoId),
  });

  const [qtyA, setQtyA] = useState(30);
  const [qtyB, setQtyB] = useState(25);
  const [qtyC, setQtyC] = useState(20);
  const [maxRps, setMaxRps] = useState(5);
  const [filtros, setFiltros] = useState<FiltrosPoolMentoria>({
    only_unanswered: false,
    include_commented_only: false,
    prioritize_target_bancas: true,
    exclude_annulled: true,
  });
  const [salvo, setSalvo] = useState(false);

  useEffect(() => {
    if (!q.data) return;
    setQtyA(q.data.qty_weight_a);
    setQtyB(q.data.qty_weight_b);
    setQtyC(q.data.qty_weight_c);
    setMaxRps(q.data.mentor_max_rps_per_day);
    setFiltros(q.data.pool_filters);
  }, [q.data]);

  const salvar = useMutation({
    mutationFn: () =>
      atualizarConfigMentoria(alunoId, {
        qty_weight_a: qtyA,
        qty_weight_b: qtyB,
        qty_weight_c: qtyC,
        mentor_max_rps_per_day: maxRps,
        pool_filters: filtros,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['mentoring-config', alunoId] });
      setSalvo(true);
      setTimeout(() => setSalvo(false), 3000);
    },
  });

  if (q.isLoading) return <Card title="Configurações da mentoria" icon={SlidersHorizontal}><Loading /></Card>;
  if (q.error) return null;

  return (
    <Card
      title="Configurações da mentoria"
      sub="Quantidade de questões por peso, teto diário de RPs e filtros do banco"
      icon={SlidersHorizontal}
    >
      <div className="stack" style={{ gap: 12 }}>
        <div className="hrow wrap" style={{ gap: 10 }}>
          <label className="field" style={{ flex: 1, minWidth: 90 }}>
            <span className="t-small-strong">Peso A (q.)</span>
            <span className="input">
              <input
                type="number"
                min={5}
                max={100}
                value={qtyA}
                disabled={somenteLeitura}
                onChange={e => setQtyA(Number(e.target.value))}
              />
            </span>
          </label>
          <label className="field" style={{ flex: 1, minWidth: 90 }}>
            <span className="t-small-strong">Peso B (q.)</span>
            <span className="input">
              <input
                type="number"
                min={5}
                max={100}
                value={qtyB}
                disabled={somenteLeitura}
                onChange={e => setQtyB(Number(e.target.value))}
              />
            </span>
          </label>
          <label className="field" style={{ flex: 1, minWidth: 90 }}>
            <span className="t-small-strong">Peso C (q.)</span>
            <span className="input">
              <input
                type="number"
                min={5}
                max={100}
                value={qtyC}
                disabled={somenteLeitura}
                onChange={e => setQtyC(Number(e.target.value))}
              />
            </span>
          </label>
        </div>

        <label className="field">
          <span className="t-small-strong">Teto de RPs por dia (mentor)</span>
          <span className="input">
            <input
              type="number"
              min={1}
              max={15}
              value={maxRps}
              disabled={somenteLeitura}
              onChange={e => setMaxRps(Number(e.target.value))}
            />
          </span>
          {q.data && (
            <span className="t-small muted">
              Aluno escolheu {q.data.student_max_rps_per_day}/dia · Efetivo atual: {q.data.effective_max_rps_per_day}/dia
            </span>
          )}
        </label>

        <div className="stack" style={{ gap: 6 }}>
          <span className="t-small-strong">Filtros do banco nas RPs</span>
          <label className="hrow" style={{ gap: 8 }}>
            <input
              type="checkbox"
              checked={filtros.only_unanswered}
              disabled={somenteLeitura}
              onChange={e => setFiltros(f => ({ ...f, only_unanswered: e.target.checked }))}
            />
            <span className="t-small">Apenas questões inéditas (não respondidas)</span>
          </label>
          <label className="hrow" style={{ gap: 8 }}>
            <input
              type="checkbox"
              checked={filtros.include_commented_only}
              disabled={somenteLeitura}
              onChange={e => setFiltros(f => ({ ...f, include_commented_only: e.target.checked }))}
            />
            <span className="t-small">Apenas questões comentadas</span>
          </label>
          <label className="hrow" style={{ gap: 8 }}>
            <input
              type="checkbox"
              checked={filtros.prioritize_target_bancas}
              disabled={somenteLeitura}
              onChange={e => setFiltros(f => ({ ...f, prioritize_target_bancas: e.target.checked }))}
            />
            <span className="t-small">Priorizar bancas-alvo do aluno</span>
          </label>
          <label className="hrow" style={{ gap: 8 }}>
            <input
              type="checkbox"
              checked={filtros.exclude_annulled}
              disabled={somenteLeitura}
              onChange={e => setFiltros(f => ({ ...f, exclude_annulled: e.target.checked }))}
            />
            <span className="t-small">Excluir questões anuladas</span>
          </label>
        </div>

        {!somenteLeitura && (
          <div className="hrow between">
            <span className="t-small c-ok">{salvo ? 'Configurações salvas.' : ''}</span>
            <Btn kind="p" sm onClick={() => salvar.mutate()} disabled={salvar.isPending}>
              {salvar.isPending ? 'Salvando…' : 'Salvar configurações'}
            </Btn>
          </div>
        )}
        {salvar.error && <p className="t-small c-bad" role="alert">{(salvar.error as Error).message}</p>}
      </div>
    </Card>
  );
}

const prazoLegivel = (iso: string) => { const [a, m, d] = iso.split('-'); return `${d}/${m}/${a}`; };

function Objetivos({ alunoId }: { alunoId: string }) {
  const { user } = useAuth();
  const { somenteLeitura } = useEscopo();
  const qc = useQueryClient();
  const [novo, setNovo] = useState(false);
  const q = useQuery({ queryKey: ['plano', alunoId], queryFn: () => listarObjetivos(alunoId) });
  const atualizar = () => qc.invalidateQueries({ queryKey: ['plano', alunoId] });
  const mudar = useMutation({ mutationFn: (v: { id: string; campos: Parameters<typeof atualizarObjetivo>[1] }) => atualizarObjetivo(v.id, v.campos), onSuccess: atualizar });
  const apagar = useMutation({ mutationFn: (id: string) => excluirObjetivo(id), onSuccess: atualizar });

  if (q.isLoading) return <Card title="Plano combinado"><Loading /></Card>;
  if (q.error) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />;
  const todos = q.data ?? [];
  const abertos = todos.filter(o => !o.done_at), feitos = todos.filter(o => o.done_at);
  const linha = (o: Objetivo) => (
    <LinhaDoObjetivo key={o.id} o={o} meu={o.author_id === user?.id} somenteLeitura={somenteLeitura}
      mudar={campos => mudar.mutate({ id: o.id, campos })} apagar={() => { if (window.confirm('Apagar este objetivo?')) apagar.mutate(o.id); }} />
  );
  return (
    <Card title="Plano combinado" sub={todos.length ? `${abertos.length} em andamento` : undefined} icon={ClipboardList} right={<Btn kind="s" sm icon={Plus} onClick={() => setNovo(true)} locked={somenteLeitura}>Novo objetivo</Btn>}>
      {!todos.length ? <Empty icon={ClipboardList} title="Nenhum objetivo combinado">Registre o que você e o aluno combinaram, com prazo, para acompanhar o progresso.</Empty> : (
        <div>
          {abertos.map(linha)}
          {feitos.length > 0 && <p className="t-small-strong" style={{ marginTop: 12 }}>Concluídos</p>}
          {feitos.map(linha)}
        </div>
      )}
      {(mudar.error || apagar.error) && <p className="t-small c-bad" role="alert">{((mudar.error ?? apagar.error) as Error).message}</p>}
      {novo && <NovoObjetivo alunoId={alunoId} fechar={() => setNovo(false)} />}
    </Card>
  );
}

function LinhaDoObjetivo({ o, meu, somenteLeitura, mudar, apagar }: { o: Objetivo; meu: boolean; somenteLeitura: boolean; mudar: (c: { progresso?: number; concluido?: boolean }) => void; apagar: () => void }) {
  const atrasado = !o.done_at && !!o.due_date && o.due_date < diaSP();
  return (
    <div className="objetivo">
      <div className="hrow wrap between">
        <span className="t-strong">{o.title}</span>
        <span className="hrow">
          {o.done_at ? <Pill tone="ok" icon={CheckCircle2}>Concluído</Pill> : atrasado ? <Pill tone="bad">Prazo vencido</Pill> : null}
          {o.due_date && <span className="t-small muted">prazo {prazoLegivel(o.due_date)}</span>}
        </span>
      </div>
      {o.detail && <p className="t-small" style={{ whiteSpace: 'pre-wrap' }}>{o.detail}</p>}
      <Bar p={o.progress} tone={o.done_at ? 'ok' : atrasado ? 'bad' : 'teal'} />
      <div className="hrow wrap between">
        <span className="t-small muted">{o.progress}% · combinado por {meu ? 'você' : o.author_name}</span>
        {!somenteLeitura && (
          <span className="hrow wrap">
            {!o.done_at && <input type="range" min={0} max={100} step={5} defaultValue={o.progress} aria-label={`Progresso de ${o.title}`} onMouseUp={e => mudar({ progresso: Number(e.currentTarget.value) })} onTouchEnd={e => mudar({ progresso: Number(e.currentTarget.value) })} onKeyUp={e => mudar({ progresso: Number(e.currentTarget.value) })} style={{ width: 120 }} />}
            <Btn kind="g" sm onClick={() => mudar({ concluido: !o.done_at })}>{o.done_at ? 'Reabrir' : 'Concluir'}</Btn>
            {meu && <button type="button" className="ibtn plain" aria-label="Apagar objetivo" onClick={apagar}><Trash2 size={16} aria-hidden /></button>}
          </span>
        )}
      </div>
    </div>
  );
}

function NovoObjetivo({ alunoId, fechar }: { alunoId: string; fechar: () => void }) {
  const qc = useQueryClient();
  const [titulo, setTitulo] = useState('');
  const [detalhe, setDetalhe] = useState('');
  const [prazo, setPrazo] = useState('');
  const salvar = useMutation({
    mutationFn: () => criarObjetivo(alunoId, { titulo: titulo.trim(), detalhe: detalhe.trim(), prazo: prazo || null }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['plano', alunoId] }); fechar(); },
  });
  return (
    <Sheet titulo="Novo objetivo" fechar={fechar} aoEnviar={() => salvar.mutate()} enviar="Salvar objetivo" enviando={salvar.isPending} desabilitado={!titulo.trim()} erro={salvar.error}>
      <label className="field"><span className="t-small-strong">Objetivo</span><span className="input"><input required maxLength={160} value={titulo} onChange={e => setTitulo(e.target.value)} placeholder="Ex.: fechar Pediatria até o simulado de dezembro" /></span></label>
      <label className="field"><span className="t-small-strong">Detalhe (opcional)</span><span className="input area"><textarea rows={3} maxLength={1000} value={detalhe} onChange={e => setDetalhe(e.target.value)} /></span></label>
      <label className="field"><span className="t-small-strong">Prazo (opcional)</span><span className="input"><input type="date" min={diaSP()} value={prazo} onChange={e => setPrazo(e.target.value)} /></span></label>
    </Sheet>
  );
}
