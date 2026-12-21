import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CalendarPlus, Check, ChevronRight, Copy, Info, RefreshCw, Unlink } from 'lucide-react';
import { Sheet } from '@/components/Sheet';
import { Btn, Callout, ErrorBox, Loading } from '@/components/ui';
import {
  ativarFeedCalendarioMentor,
  desligarFeedCalendarioMentor,
  regenerarFeedCalendarioMentor,
  type FeedCalendarioMentor,
} from '@/lib/api/acompanhamento';
import { detectarPlataforma, opcoesDeCalendarioMentor, type OpcaoDeCalendario } from '@/lib/calendarioSync';

async function copiarTexto(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    try {
      const el = document.createElement('textarea');
      el.value = texto;
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(el);
      return ok;
    } catch {
      return false;
    }
  }
}

export function SincronizarAgendaSheet({ fechar }: { fechar: () => void }) {
  const qc = useQueryClient();
  const [feed, setFeed] = useState<FeedCalendarioMentor | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<Error | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const plataforma = useMemo(
    () => detectarPlataforma({
      userAgent: navigator.userAgent,
      platform: navigator.platform,
      maxTouchPoints: navigator.maxTouchPoints,
    }),
    [],
  );

  const opcoes = useMemo(
    () => (feed?.links ? opcoesDeCalendarioMentor(plataforma, feed.links) : []),
    [plataforma, feed],
  );

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const dados = await ativarFeedCalendarioMentor();
      setFeed(dados);
      void qc.invalidateQueries({ queryKey: ['mentor-calendar-feed'] });
    } catch (e) {
      setErro(e instanceof Error ? e : new Error('Não foi possível preparar o link de sincronização.'));
    } finally {
      setCarregando(false);
    }
  }, [qc]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function escolher(opcao: OpcaoDeCalendario) {
    if (opcao.acao === 'copiar' && opcao.valor) {
      const ok = await copiarTexto(opcao.valor);
      if (ok) {
        setCopiado(true);
        setAviso('Link copiado. Cole em "Adicionar por URL" no aplicativo de calendário do seu celular.');
        window.setTimeout(() => setCopiado(false), 3000);
      } else {
        setAviso('Não foi possível copiar automaticamente. Copie o link abaixo manualmente.');
      }
      return;
    }
    if (!opcao.href) return;
    if (opcao.novaAba) {
      window.open(opcao.href, '_blank', 'noopener,noreferrer');
    } else {
      window.location.href = opcao.href;
    }
  }

  async function regenerar() {
    if (!window.confirm('Gerar um novo link? O link anterior vai parar de atualizar nos aparelhos já conectados.')) {
      return;
    }
    setOcupado(true);
    setErro(null);
    setAviso(null);
    try {
      const novo = await regenerarFeedCalendarioMentor();
      setFeed(novo);
      setAviso('Novo link gerado. O anterior foi revogado na hora.');
      void qc.invalidateQueries({ queryKey: ['mentor-calendar-feed'] });
    } catch (e) {
      setErro(e instanceof Error ? e : new Error('Não foi possível gerar um novo link.'));
    } finally {
      setOcupado(false);
    }
  }

  async function desligar() {
    if (!window.confirm('Desligar a sincronização? Seu celular deixará de receber atualizações dos lembretes.')) {
      return;
    }
    setOcupado(true);
    setErro(null);
    try {
      await desligarFeedCalendarioMentor();
      void qc.invalidateQueries({ queryKey: ['mentor-calendar-feed'] });
      fechar();
    } catch (e) {
      setErro(e instanceof Error ? e : new Error('Não foi possível desligar a sincronização.'));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Sheet titulo="Sincronizar agenda no celular" fechar={fechar} aoEnviar={fechar} enviar="Fechar">
      <p className="t-small muted">
        Assine sua agenda no Google Agenda, Calendário da Apple (iPhone/iPad) ou Outlook. Seus compromissos,
        contatos agendados e pendências com data aparecem automaticamente com lembrete 15 minutos antes.
      </p>

      {carregando && <Loading />}
      {!carregando && erro && <ErrorBox error={erro} onRetry={() => void carregar()} />}

      {!carregando && !erro && feed?.ativo && feed.links && (
        <div className="stack">
          <div className="stack-s" role="list" aria-label="Aplicativos de calendário">
            {opcoes.map(opcao => (
              <button
                key={opcao.id}
                type="button"
                className={opcao.destaque ? 'btn btn-p' : 'btn btn-s'}
                style={{ justifyContent: 'space-between', width: '100%', padding: '12px 14px', height: 'auto' }}
                onClick={() => void escolher(opcao)}
              >
                <span style={{ textAlign: 'left' }}>
                  <span style={{ display: 'block', fontWeight: 700 }}>{opcao.rotulo}</span>
                  {opcao.legenda && (
                    <span className="t-small" style={{ opacity: 0.85, fontWeight: 400 }}>
                      {opcao.legenda}
                    </span>
                  )}
                </span>
                <span className="hrow" style={{ gap: 6 }}>
                  {opcao.acao === 'copiar' ? (
                    copiado ? <><Check size={15} aria-hidden /> Copiado</> : <Copy size={15} aria-hidden />
                  ) : (
                    <ChevronRight size={16} aria-hidden />
                  )}
                </span>
              </button>
            ))}
          </div>

          {aviso && (
            <Callout icon={CalendarPlus} tone="teal">
              <p className="t-small">{aviso}</p>
            </Callout>
          )}

          <Callout icon={Info} tone="amber">
            <p className="t-small">
              O link é pessoal e privado: não compartilhe. Por privacidade (LGPD), vão apenas o título do
              compromisso, o primeiro nome do aluno e o link do Meet (sem e-mails nem anotações privadas).
            </p>
          </Callout>

          <div className="hrow wrap" style={{ justifyContent: 'space-between', gap: 8 }}>
            <Btn kind="g" sm icon={RefreshCw} disabled={ocupado} onClick={() => void regenerar()}>
              Gerar novo link
            </Btn>
            <Btn kind="g" sm icon={Unlink} disabled={ocupado} onClick={() => void desligar()}>
              Desligar sincronização
            </Btn>
          </div>
        </div>
      )}
    </Sheet>
  );
}
