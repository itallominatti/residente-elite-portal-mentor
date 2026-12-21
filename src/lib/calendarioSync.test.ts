import { describe, expect, it } from 'vitest';
import { detectarPlataforma, opcoesDeCalendarioMentor, type LinksCalendarioMentor } from '@/lib/calendarioSync';

const LINKS: LinksCalendarioMentor = {
  webcal: 'webcal://api.residente-elite.com/api/v1/mentoring/calendar/tok.ics',
  https: 'https://api.residente-elite.com/api/v1/mentoring/calendar/tok.ics',
  google: 'https://calendar.google.com/calendar/r?cid=webcal%3A%2F%2Fapi.residente-elite.com%2Fapi%2Fv1%2Fmentoring%2Fcalendar%2Ftok.ics',
  outlook: 'https://outlook.live.com/calendar/0/addfromweb?url=https%3A%2F%2Fapi.residente-elite.com%2Fapi%2Fv1%2Fmentoring%2Fcalendar%2Ftok.ics',
};

describe('calendarioSync', () => {
  it('detecta iOS, macOS, Android e Windows', () => {
    expect(detectarPlataforma({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)' })).toBe('ios');
    expect(detectarPlataforma({ platform: 'MacIntel', maxTouchPoints: 5 })).toBe('ios');
    expect(detectarPlataforma({ platform: 'MacIntel', maxTouchPoints: 0 })).toBe('macos');
    expect(detectarPlataforma({ userAgent: 'Mozilla/5.0 (Linux; Android 15)' })).toBe('android');
    expect(detectarPlataforma({ platform: 'Win32' })).toBe('windows');
  });

  it('destaca Calendário da Apple no iOS e Google Agenda no Android', () => {
    const ios = opcoesDeCalendarioMentor('ios', LINKS);
    expect(ios[0]?.id).toBe('apple');
    expect(ios[0]?.destaque).toBe(true);

    const android = opcoesDeCalendarioMentor('android', LINKS);
    expect(android[0]?.id).toBe('google');
    expect(android[0]?.destaque).toBe(true);
    expect(android.some(o => o.id === 'apple')).toBe(false);
  });
});
