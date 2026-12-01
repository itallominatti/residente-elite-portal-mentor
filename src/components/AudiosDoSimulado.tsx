/**
 * Recados em áudio do mentor/professor por grande área em um simulado do aluno.
 * Permite ouvir áudios existentes, gravar pelo microfone ou enviar arquivo de áudio, e apagar.
 * No modo somente leitura ("ver como"), exibe apenas a escuta.
 */
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Mic, Square, Trash2, Upload, Volume2 } from 'lucide-react';
import { Btn, ErrorBox, Loading, Pill } from '@/components/ui';
import { useEscopo } from '@/contexts/EscopoContext';
import {
  apagarAudioDoProfessor,
  enviarAudioDoProfessor,
  listarAudiosDoProfessor,
  type AudioDoProfessor,
} from '@/lib/api/professorAudio';
import { dataCurta } from '@/lib/format';

const fmtDuracao = (seg: number) => {
  const m = Math.floor(seg / 60);
  const s = Math.floor(seg % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
};

export function AudiosDoSimulado({ examId, alunoId }: { examId: string; alunoId: string }) {
  const { somenteLeitura } = useEscopo();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['audios-professor', examId, alunoId],
    queryFn: () => listarAudiosDoProfessor(examId, alunoId),
    staleTime: 60_000,
  });

  const [gravandoArea, setGravandoArea] = useState<string | null>(null);
  const [segundos, setSegundos] = useState(0);
  const [erroMic, setErroMic] = useState<string | null>(null);
  const gravadorRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const inicioRef = useRef<number>(0);

  useEffect(() => {
    if (!gravandoArea) return;
    const t = window.setInterval(() => setSegundos(Math.floor((Date.now() - inicioRef.current) / 1000)), 500);
    return () => window.clearInterval(t);
  }, [gravandoArea]);

  useEffect(() => () => {
    gravadorRef.current?.stream.getTracks().forEach(t => t.stop());
  }, []);

  const enviar = useMutation({
    mutationFn: (v: { area: string; blob: Blob; duracao: number; nome?: string }) =>
      enviarAudioDoProfessor(examId, alunoId, v.area, v.blob, v.duracao, v.nome),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['audios-professor', examId, alunoId] }),
  });

  const apagar = useMutation({
    mutationFn: (audioId: string) => apagarAudioDoProfessor(examId, audioId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['audios-professor', examId, alunoId] }),
  });

  const iniciarGravacao = async (area: string) => {
    setErroMic(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErroMic('Este navegador não suporta gravação direta. Use "Enviar arquivo" para subir um áudio.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      inicioRef.current = Date.now();
      setSegundos(0);
      setGravandoArea(area);
      rec.ondataavailable = e => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      rec.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        const duracao = Math.max(1, (Date.now() - inicioRef.current) / 1000);
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
        setGravandoArea(null);
        if (blob.size > 0) enviar.mutate({ area, blob, duracao });
      };
      gravadorRef.current = rec;
      rec.start();
    } catch {
      setErroMic('Não foi possível acessar o microfone. Verifique a permissão do navegador.');
    }
  };

  const pararGravacao = () => {
    if (gravadorRef.current && gravadorRef.current.state !== 'inactive') {
      gravadorRef.current.stop();
    }
  };

  const enviarArquivo = (area: string, arquivo: File | undefined) => {
    if (!arquivo) return;
    setErroMic(null);
    enviar.mutate({ area, blob: arquivo, duracao: 1, nome: arquivo.name });
  };

  if (q.isLoading) return <Loading>Carregando áudios por área…</Loading>;
  if (q.error) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />;
  const areas = q.data?.areas ?? [];
  const porArea = new Map<string, AudioDoProfessor>();
  for (const a of q.data?.audios ?? []) porArea.set(a.area, a);
  if (!areas.length && !porArea.size) return null;

  const listaAreas = areas.length ? areas : [...porArea.keys()];

  return (
    <div className="stack-s audio-sec">
      <div className="hrow between wrap">
        <div className="hrow">
          <Volume2 size={16} className="c-teal" aria-hidden />
          <span className="t-small-strong">Áudios da mentoria por área</span>
        </div>
        <span className="t-tiny muted">O aluno ouve cada recado dentro do resultado deste simulado.</span>
      </div>

      {erroMic && <p className="t-small c-bad" role="alert">{erroMic}</p>}
      {enviar.error && <p className="t-small c-bad" role="alert">{(enviar.error as Error).message}</p>}
      {apagar.error && <p className="t-small c-bad" role="alert">{(apagar.error as Error).message}</p>}

      <div className="audio-grid">
        {listaAreas.map(area => {
          const audio = porArea.get(area);
          const gravandoEsta = gravandoArea === area;
          const ocupado = enviar.isPending || apagar.isPending || (gravandoArea !== null && !gravandoEsta);

          return (
            <div key={area} className="audio-card">
              <div className="hrow between wrap">
                <span className="t-small-strong">{area}</span>
                {audio && (
                  <Pill tone="ok">
                    {fmtDuracao(audio.duration_seconds)} · {dataCurta(audio.created_at)}
                  </Pill>
                )}
              </div>

              {audio ? (
                <div className="stack-xs">
                  <audio controls preload="none" src={audio.audio_url} style={{ width: '100%', height: 34 }} />
                  {audio.uploaded_by_name && (
                    <span className="t-tiny muted">Por {audio.uploaded_by_name}</span>
                  )}
                </div>
              ) : (
                <p className="t-tiny muted">Sem áudio gravado para esta área.</p>
              )}

              {!somenteLeitura && (
                <div className="hrow wrap">
                  {gravandoEsta ? (
                    <Btn kind="danger" sm icon={Square} onClick={pararGravacao}>
                      Parar ({fmtDuracao(segundos)})
                    </Btn>
                  ) : (
                    <Btn kind="s" sm icon={Mic} disabled={ocupado} onClick={() => iniciarGravacao(area)}>
                      {audio ? 'Regravar' : 'Gravar'}
                    </Btn>
                  )}

                  {!gravandoEsta && (
                    <label className={`btn btn-g sm${ocupado ? ' locked' : ''}`} style={{ cursor: ocupado ? 'not-allowed' : 'pointer' }}>
                      <Upload size={14} aria-hidden />
                      <span>Enviar arquivo</span>
                      <input
                        type="file"
                        accept="audio/*"
                        hidden
                        disabled={ocupado}
                        onChange={e => { enviarArquivo(area, e.target.files?.[0]); e.target.value = ''; }}
                      />
                    </label>
                  )}

                  {audio && !gravandoEsta && (
                    <Btn
                      kind="g"
                      sm
                      icon={Trash2}
                      disabled={ocupado}
                      aria-label={`Apagar áudio de ${area}`}
                      onClick={() => apagar.mutate(audio.id)}
                    >
                      Apagar
                    </Btn>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
