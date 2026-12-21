export type Plataforma = 'ios' | 'macos' | 'android' | 'windows' | 'outro';

export interface DadosDoAparelho {
  userAgent?: string | null;
  platform?: string | null;
  maxTouchPoints?: number | null;
}

export interface LinksCalendarioMentor {
  webcal: string;
  https: string;
  google: string;
  outlook: string;
}

export type IdDaOpcao = 'google' | 'apple' | 'outlook' | 'copiar';

export interface OpcaoDeCalendario {
  id: IdDaOpcao;
  rotulo: string;
  href?: string;
  acao?: 'copiar';
  valor?: string;
  novaAba?: boolean;
  legenda?: string;
  destaque: boolean;
}

export const LEGENDA_RECOMENDADA = 'Recomendado neste aparelho';
export const LEGENDA_COPIAR = 'Para outro app de calendário';

export function detectarPlataforma(d: DadosDoAparelho): Plataforma {
  const ua = d.userAgent ?? '';
  const plat = d.platform ?? '';
  const toques = d.maxTouchPoints ?? 0;

  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Mac/i.test(plat) || /Macintosh|Mac OS X/i.test(ua)) {
    return toques > 1 ? 'ios' : 'macos';
  }
  if (/Android/i.test(ua)) return 'android';
  if (/Win/i.test(plat) || /Windows/i.test(ua)) return 'windows';
  return 'outro';
}

export function opcoesDeCalendarioMentor(
  plataforma: Plataforma,
  links: LinksCalendarioMentor,
): OpcaoDeCalendario[] {
  const google: OpcaoDeCalendario = {
    id: 'google',
    rotulo: 'Google Agenda',
    href: links.google,
    novaAba: true,
    destaque: false,
  };
  const outlook: OpcaoDeCalendario = {
    id: 'outlook',
    rotulo: 'Outlook',
    href: links.outlook,
    novaAba: true,
    destaque: false,
  };
  const copiar: OpcaoDeCalendario = {
    id: 'copiar',
    rotulo: 'Copiar link',
    acao: 'copiar',
    valor: links.https,
    legenda: LEGENDA_COPIAR,
    destaque: false,
  };
  const apple: OpcaoDeCalendario = {
    id: 'apple',
    rotulo: 'Calendário da Apple',
    href: links.webcal,
    destaque: false,
  };

  if (plataforma === 'ios' || plataforma === 'macos') {
    return [{ ...apple, destaque: true, legenda: LEGENDA_RECOMENDADA }, google, outlook, copiar];
  }
  if (plataforma === 'android' || plataforma === 'windows') {
    return [{ ...google, destaque: true, legenda: LEGENDA_RECOMENDADA }, copiar, outlook];
  }
  return [{ ...google, destaque: true, legenda: LEGENDA_RECOMENDADA }, apple, outlook, copiar];
}
