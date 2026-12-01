/**
 * Preferência de tema (claro / escuro) do portal do mentor.
 * Salva em `localStorage` com fallback seguro quando o storage não existe.
 */
export type Tema = 'light' | 'dark';

const CHAVE = 'portal_tema';

export function lerTema(): Tema {
  try {
    const salvo = typeof localStorage !== 'undefined' ? localStorage.getItem(CHAVE) : null;
    if (salvo === 'dark' || salvo === 'light') return salvo;
  } catch { /* sem storage */ }
  return 'light';
}

export function aplicarTema(tema: Tema): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = tema;
  }
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(CHAVE, tema);
  } catch { /* sem storage */ }
}

export function alternarTema(atual: Tema): Tema {
  const proximo: Tema = atual === 'dark' ? 'light' : 'dark';
  aplicarTema(proximo);
  return proximo;
}
