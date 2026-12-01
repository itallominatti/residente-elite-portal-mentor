import { describe, expect, it } from 'vitest';
import { alternarTema, aplicarTema, lerTema } from '@/lib/tema';

describe('tema claro/escuro', () => {
  it('inicia no claro e alterna entre dark e light atualizando o dataset', () => {
    aplicarTema('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(lerTema()).toBe('light');

    const proximo = alternarTema('light');
    expect(proximo).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');

    const volta = alternarTema(proximo);
    expect(volta).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});
