/**
 * API de mentira, SÓ para desenvolvimento (`VITE_MOCK_API=true npm run dev`).
 * Intercepta o `fetch` para a URL da API e responde com dados fictícios nos
 * mesmos formatos do elite-med-back-end. Nunca entra no build de produção:
 * `main.tsx` só a importa quando `import.meta.env.DEV`.
 *
 * Entrar: qualquer senha. E-mail começando com "admin" entra como admin;
 * "vazio" entra como mentora sem mentorandos; o resto, como a Dra. Ana.
 */
import { API_BASE_URL, FEATURES } from '@/config';
import { responderAcompanhamento, revisoesDoAlunoNoMock, sugerirNoMock } from '@/mocks/acompanhamento';

const ANA = 'm-ana', PEDRO = 'm-pedro', HELENA = 'm-helena', ADMIN = 'u-admin';
const agora = Date.now();
const iso = (horasAtras: number) => new Date(agora - horasAtras * 3600_000).toISOString();

const ALUNOS: [string, string, string][] = [
  ['a-rafael', 'Rafael Teixeira', ANA], ['a-camila', 'Camila Duarte', ANA], ['a-bruno', 'Bruno Albuquerque', ANA], ['a-natalia', 'Natália Freitas', ANA],
  ['a-leticia', 'Letícia Moura', ANA], ['a-amanda', 'Amanda Queiroz', ANA], ['a-marina', 'Marina Ribeiro', ANA], ['a-thiago', 'Thiago Farias', ANA],
  ['a-juliana', 'Juliana Pires', ANA], ['a-isabela', 'Isabela Cunha', ANA], ['a-lucas', 'Lucas Pimentel', PEDRO], ['a-sofia', 'Sofia Bastos', PEDRO],
];
const nomeDoMentor: Record<string, string> = { [ANA]: 'Dra. Ana Souza', [PEDRO]: 'Dr. Pedro Lima', [HELENA]: 'Dra. Helena Prado', [ADMIN]: 'Rodrigo Campos' };

const RADAR: Record<string, [string, string][]> = {
  'a-rafael': [['sem_questoes_7d', '9 dias sem responder questão'], ['meta_baixa_2_semanas', 'Abaixo de 50% da meta nas 2 últimas semanas'], ['revisoes_atrasadas', '8 revisões atrasadas'], ['queda_de_acerto', 'Acerto caiu de 71% para 58%']],
  'a-camila': [['queda_de_acerto', 'Acerto caiu de 74% para 61%'], ['revisoes_atrasadas', '3 revisões atrasadas']],
  'a-bruno': [['sem_questoes_7d', '8 dias sem responder questão']],
  'a-leticia': [['revisoes_atrasadas', '6 revisões atrasadas']],
  'a-amanda': [['queda_de_acerto', 'Acerto caiu de 73% para 63%']],
  'a-lucas': [['simulado_abandonado', 'Simulado parado há 2 dias']],
};
const CONVERSAS: Record<string, [number, boolean, string, number]> = { // horas atrás, última é do aluno?, prévia, não lidas
  'a-rafael': [14, true, 'Dra., estou meio desanimado. Fiquei quase 10 dias sem estudar…', 1],
  'a-camila': [50, true, 'Posso trocar o horário da nossa conversa?', 1],
  'a-bruno': [75, true, 'Dra., consegui ver as aulas de trauma mas…', 1],
  'a-marina': [30, false, 'Ótimo avanço no simulado de sábado!', 0],
  'a-thiago': [120, false, 'Perfeito, seguimos assim.', 0],
  'a-juliana': [8, false, 'Obrigada, Dra.! Vou revisar hoje.', 0],
  'a-leticia': [96, false, 'Combinado, me avisa na sexta.', 0],
  'a-lucas': [20, true, 'Dr., o simulado travou na questão 40', 1],
};
const mensagens: Record<string, { id: string; author_id: string; author_name: string; body: string; created_at: string }[]> = {
  't-a-rafael': [
    { id: '1', author_id: ANA, author_name: 'Dra. Ana Souza', body: 'Rafael, vi o simulado 07 (62%). A queda veio mais de Cardiologia. Vamos olhar juntos?', created_at: iso(260) },
    { id: '2', author_id: 'a-rafael', author_name: 'Rafael Teixeira', body: 'Pode ser, Dra. Só que essa semana está puxada com os plantões.', created_at: iso(240) },
    { id: '3', author_id: ANA, author_name: 'Dra. Ana Souza', body: 'Sem problema. Me manda quando tiver uma janela.', created_at: iso(215) },
    { id: '4', author_id: 'a-rafael', author_name: 'Rafael Teixeira', body: 'Dra., estou meio desanimado. Fiquei quase 10 dias sem estudar por causa dos plantões e agora a lista de revisões assusta. Será que ainda dá tempo para a USP?', created_at: iso(14) },
  ],
};
const metas: Record<string, { weekly_questions: number; weekly_hours: number | null; set_by_name: string; updated_at: string } | null> = {
  'a-rafael': { weekly_questions: 150, weekly_hours: 10, set_by_name: 'Dra. Ana Souza', updated_at: iso(1000) },
};

type Ctx = { user: string; role: string };
let quem: Ctx = { user: ANA, role: 'mentor' };
try { const s = sessionStorage.getItem('mock_user'); if (s) quem = JSON.parse(s); } catch { /* sem storage */ }

const desvinculados = new Set<string>();
const plannerMock: Record<string, Array<{
  id: string; user_id: string; kind: string; title: string;
  scheduled_date: string | null; suggested_week_start?: string | null;
  estimated_minutes: number | null; completed: boolean; completed_at: string | null;
  notes: string; source: 'aluno' | 'mentor'; created_by_id: string | null;
  video_id: string | null; exam_id: string | null;
}>> = {
  'a-rafael': [
    {
      id: 'pl-1', user_id: 'a-rafael', kind: 'aula', title: 'Aula de Insuficiência Cardíaca — Bloco 1',
      scheduled_date: new Date().toISOString().slice(0, 10), estimated_minutes: 45,
      completed: false, completed_at: null, notes: 'Focar em critérios diagnósticos',
      source: 'mentor', created_by_id: ANA, video_id: null, exam_id: null,
    },
    {
      id: 'pl-2', user_id: 'a-rafael', kind: 'simulado', title: 'Simulado ENAMED 2026 — Caderno A',
      scheduled_date: new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10), estimated_minutes: 180,
      completed: false, completed_at: null, notes: 'Fazer cronometrado',
      source: 'mentor', created_by_id: ANA, video_id: null, exam_id: null,
    },
  ],
};
const audiosMock: Record<string, { id: string; area: string; audio_url: string; duration_seconds: number; uploaded_by_name: string | null; created_at: string }[]> = {};
const escopo = () => (quem.role === 'admin' ? ALUNOS : ALUNOS.filter(a => a[2] === quem.user)).filter(a => !desvinculados.has(`v-${a[0]}`));
const json = (body: unknown, status = 200) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const atende = (aluno: string) => quem.role === 'admin' || escopo().some(a => a[0] === aluno);

function thread(a: [string, string, string]) {
  const c = CONVERSAS[a[0]];
  return { id: c ? `t-${a[0]}` : null, student_id: a[0], student_name: a[1], mentor_id: a[2], mentor_name: nomeDoMentor[a[2]], last_message_at: c ? iso(c[0]) : null, last_message_preview: c?.[2] ?? '', last_message_author_is_student: c?.[1] ?? false, unread_count: c?.[3] ?? 0, can_write: quem.role !== 'admin' || a[2] === quem.user };
}

async function responder(url: URL, init: RequestInit): Promise<Response> {
  const p = url.pathname.replace(new URL(API_BASE_URL).pathname, '');
  const metodo = (init.method ?? 'GET').toUpperCase();
  await new Promise(r => setTimeout(r, 120));

  if (p === '/auth/login/') {
    const { email } = JSON.parse(String(init.body));
    quem = String(email).startsWith('admin') ? { user: ADMIN, role: 'admin' } : String(email).startsWith('vazio') ? { user: HELENA, role: 'mentor' } : { user: ANA, role: 'mentor' };
    try { sessionStorage.setItem('mock_user', JSON.stringify(quem)); } catch { /* idem */ }
    return json({ access_token: 'mock', refresh_token: 'mock', user_id: quem.user, email, role: quem.role });
  }
  if (p === '/mentoring/tree/') {
    const mentors = [ANA, PEDRO, HELENA].map(id => ({ id, full_name: nomeDoMentor[id], email: `${id}@exemplo.com`, role: 'mentor', alunos_count: ALUNOS.filter(a => a[2] === id).length, submentores: id === ANA ? [{ id: 's-marcos', full_name: 'Dr. Marcos Vidal', email: 'marcos@exemplo.com' }] : [] }));
    return json({ mentors: quem.role === 'admin' ? mentors : mentors.filter(m => m.id === quem.user) });
  }
  if (p === '/mentoring/students/') return json({ data: escopo().map(a => ({ id: a[0], full_name: a[1], email: `${a[0].slice(2)}@exemplo.com`, mentorships: [{ mentorship_id: `v-${a[0]}`, mentor_id: a[2], mentor_name: nomeDoMentor[a[2]] }] })), meta: { has_next: false, page: 1, total_pages: 1, count: escopo().length } });
  const desv = p.match(/^\/mentoring\/students\/([^/]+)\/$/);
  if (desv && metodo === 'DELETE') {
    desvinculados.add(desv[1]!);
    return json(undefined, 204);
  }
  const audLista = p.match(/^\/exams\/([^/]+)\/professor-audios\/$/);
  if (audLista) {
    const examId = audLista[1]!;
    if (metodo === 'POST') {
      const fd = init.body as FormData;
      const area = String(fd.get('area') ?? 'Clínica Médica');
      const dur = Number(fd.get('duration_seconds') ?? 12);
      const novo = { id: `aud-${Date.now()}`, area, audio_url: '', duration_seconds: dur, uploaded_by_name: nomeDoMentor[quem.user] ?? null, created_at: new Date().toISOString() };
      audiosMock[examId] = [...(audiosMock[examId] ?? []).filter(x => x.area !== area), novo];
      return json(novo, 201);
    }
    return json({ areas: ['Clínica Médica', 'Cirurgia Geral', 'Pediatria', 'Ginecologia e Obstetrícia', 'Medicina Preventiva'], audios: audiosMock[examId] ?? [] });
  }
  const audDel = p.match(/^\/exams\/([^/]+)\/professor-audios\/([^/]+)\/$/);
  if (audDel && metodo === 'DELETE') {
    const [, examId, audioId] = audDel;
    audiosMock[examId!] = (audiosMock[examId!] ?? []).filter(x => x.id !== audioId);
    return json(undefined, 204);
  }
  if (p === '/mentoring/radar/') {
    const results = escopo().filter(a => RADAR[a[0]]).map(a => ({ id: a[0], nome: a[1], email: '', motivos: RADAR[a[0]]!.map(([codigo, texto]) => ({ codigo, texto })), resumo: ['Semana: 0 de 150 questões', '14 dias: 41 questões, 58% de acerto', 'Revisões: 8 atrasadas, 2 para hoje', 'Último simulado: Simulado Nacional 07, 62%', 'Temas críticos: Sepse, Arritmias'], rascunho: `Oi, ${a[1].split(' ')[0]}! Vi que a semana foi puxada. Quer conversar sobre como reorganizar o plano?`, conversa_id: CONVERSAS[a[0]] ? `t-${a[0]}` : null, ultima_mensagem_do_ramo_em: iso(260), pode_escrever: quem.role !== 'admin' }));
    return json({ gerado_em: iso(2), total_no_escopo: escopo().length, total_em_risco: results.length, pagina: 1, total_de_paginas: 1, results });
  }
  const meta = p.match(/^\/mentoring\/students\/([^/]+)\/goal\/$/);
  if (meta) {
    const id = meta[1]!;
    if (!atende(id)) return json({ error: 'Você não atende este aluno.' }, 403);
    if (metodo === 'PUT') { const b = JSON.parse(String(init.body)); metas[id] = { ...b, set_by_name: nomeDoMentor[quem.user], updated_at: new Date().toISOString() }; return json({ goal: metas[id] }); }
    if (metodo === 'DELETE') { metas[id] = null; return json(undefined, 204); }
    return json({ goal: metas[id] ?? null, min: 1, max: 3000, min_hours: 1, max_hours: 80 });
  }
  if (p === '/mentoring/chat/threads/') return json({ data: escopo().map(thread), meta: { count: 0, has_next: false, page: 1 } });
  if (p === '/mentoring/chat/threads/open/') { const { student_id } = JSON.parse(String(init.body)); const a = ALUNOS.find(x => x[0] === student_id); if (!a || !atende(a[0])) return json({ error: 'Você não atende este aluno.' }, 403); CONVERSAS[a[0]] ??= [0, false, '', 0]; return json(thread(a), 201); }
  const msg = p.match(/^\/mentoring\/chat\/threads\/([^/]+)\/(messages|read)\/$/);
  if (msg) {
    const id = msg[1]!;
    if (msg[2] === 'read') return json(undefined, 204);
    if (metodo === 'POST') { const nova = { id: String(Date.now()), author_id: quem.user, author_name: nomeDoMentor[quem.user], body: JSON.parse(String(init.body)).body, created_at: new Date().toISOString() }; (mensagens[id] ??= []).push(nova); const al = id.slice(2); if (CONVERSAS[al]) CONVERSAS[al] = [0, false, nova.body.slice(0, 80), 0]; return json(nova, 201); }
    const after = url.searchParams.get('after');
    const todas = mensagens[id] ?? [];
    return json({ results: after ? todas.filter(m => m.created_at > after) : todas });
  }
  if (p === '/revision/calendar-items/') {
    const id = url.searchParams.get('user_id') ?? '';
    if (!atende(id)) return json({ error: 'Você não atende este aluno.' }, 403);
    const parou = id === 'a-rafael';
    const items = [3, 6, 9, 13, 15, 20, 24, 31, 38, 45, 52, 60].filter(d => !parou || d > 9).map((d, i) => ({ kind: i % 3 ? 'isolated_revision' : 'registered_simulado', id: `c${i}`, date: new Date(agora - d * 86400000).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }), occurred_at: iso(d * 24 + 3), title: ['Simulado Nacional 07', 'Sepse', 'Arritmias', 'Simulado USP 2024', 'Pneumonia', 'Insuficiência cardíaca', 'Simulado Nacional 06', 'Trauma', 'Apendicite', 'Simulado Nacional 05', 'Bronquiolite', 'Pré-eclâmpsia'][i], theme_id: null, category_name: i % 3 ? 'Clínica Médica' : null, questions_total: i % 3 ? 20 : 100, questions_correct: i % 3 ? 11 + (i % 6) : 62 + i, accuracy_percentage: i % 3 ? (11 + (i % 6)) * 5 : 62 + i }));
    return json({ timezone: 'America/Sao_Paulo', start: url.searchParams.get('start') ?? '', end: url.searchParams.get('end') ?? '', items });
  }
  if (/^\/revision\/students\/[^/]+\/resets\/$/.test(p)) return json({ results: p.includes('a-rafael') ? [{ id: 'r1', reset_at: iso(900), themes_restarted: 12, schedules_pending_removed: 18, mentor_suggestions_removed: 0 }] : [] });
  if (p === '/revision/evolution/') {
    const id = url.searchParams.get('user_id') ?? '';
    if (!atende(id)) return json({ error: 'Você não atende este aluno.' }, 403);
    // Rafael parou há 9 dias; os outros têm uma rotina regular. Contatos datados por dia, para o gráfico semanal e a constância.
    const parou = id === 'a-rafael';
    const contacts = (tema: string, base: number) => Array.from({ length: 84 }, (_, d) => d).filter(d => (d * 7 + tema.length) % 3 !== 0 && (!parou || d > 9) && new Date(agora - d * 86400000).getDay() !== 4)
      .map(d => { const feitas = 6 + ((d * 5 + base) % 17); const certas = Math.round(feitas * Math.max(0.35, (parou ? 0.72 - Math.max(0, 40 - d) * 0.004 * (d < 40 ? 1 : 0) - (d < 26 ? 0.1 : 0) : 0.68) + ((d % 5) - 2) * 0.02)); return { id: `${tema}${d}`, contact_type: 'rp1', contact_date: new Date(agora - d * 86400000 - 3 * 3600000).toISOString(), questions_done: feitas, questions_correct: certas, accuracy_percentage: Math.round((certas / feitas) * 100) }; });
    const tema = (nome: string, area: string, base: number) => { const cs = contacts(nome, base); const f = cs.reduce((x, c) => x + c.questions_done, 0), c = cs.reduce((x, k) => x + k.questions_correct, 0); return { theme_id: nome, theme_name: nome, theme_weight: 'A', category_id: area, category_name: area, total_contacts: cs.length, total_questions_done: f, total_questions_correct: c, overall_accuracy: f ? (c / f) * 100 : 0, current_stage: 'primeira', next_scheduled_date: null, schedules: [], contacts: cs }; };
    const results = [tema('Sepse', 'Clínica Médica', 3), tema('Arritmias', 'Clínica Médica', 7), tema('Pneumonia', 'Clínica Médica', 1), tema('Trauma', 'Cirurgia', 5), tema('Apendicite', 'Cirurgia', 2), tema('Bronquiolite', 'Pediatria', 9), tema('Pré-eclâmpsia', 'Ginecologia e Obstetrícia', 4)];
    const f = results.reduce((x, r) => x + r.total_questions_done, 0), c = results.reduce((x, r) => x + r.total_questions_correct, 0);
    return json({ count: results.length, page: 1, page_size: 50, total_pages: 1, summary: { total_themes: results.length, total_questions_done: f, total_questions_correct: c, overall_accuracy: f ? (c / f) * 100 : 0, total_schedules_completed: 88, total_schedules_pending: 14 }, results });
  }
  if (p === '/revision/priority-themes/') {
    const id = url.searchParams.get('user_id') ?? '';
    if (id && !atende(id)) return json({ error: 'Você não atende este aluno.' }, 403);
    const busca = (url.searchParams.get('name') ?? '').trim().toLowerCase();
    const cat = url.searchParams.get('category_id') ?? '';
    const filtrar = <T extends { theme_name: string; category_id: string }>(arr: T[]) =>
      arr.filter(t => (!busca || t.theme_name.toLowerCase().includes(busca)) && (!cat || t.category_id === cat));
    const crit = filtrar([
      { theme_id: 'Sepse', theme_name: 'Sepse', theme_weight: 'A', category_id: 'Clínica Médica', category_name: 'Clínica Médica', total_questions_done: 38, total_questions_correct: 16, overall_accuracy: 42, current_stage: 'segunda', next_scheduled_date: iso(-48) },
      { theme_id: 'Arritmias', theme_name: 'Arritmias', theme_weight: 'A', category_id: 'Clínica Médica', category_name: 'Clínica Médica', total_questions_done: 44, total_questions_correct: 21, overall_accuracy: 48, current_stage: 'terceira', next_scheduled_date: iso(-96) },
    ]);
    const prio = filtrar([
      { theme_id: 'Trauma', theme_name: 'Trauma', theme_weight: 'A', category_id: 'Cirurgia', category_name: 'Cirurgia', total_questions_done: 30, total_questions_correct: 19, overall_accuracy: 63, current_stage: 'segunda', next_scheduled_date: iso(-72) },
      { theme_id: 'Bronquiolite', theme_name: 'Bronquiolite', theme_weight: 'B', category_id: 'Pediatria', category_name: 'Pediatria', total_questions_done: 24, total_questions_correct: 14, overall_accuracy: 58, current_stage: 'primeira', next_scheduled_date: iso(-120) },
    ]);
    const sup = filtrar([
      { theme_id: 'Apendicite', theme_name: 'Apendicite', theme_weight: 'B', category_id: 'Cirurgia', category_name: 'Cirurgia', total_questions_done: 22, total_questions_correct: 16, overall_accuracy: 73, current_stage: 'terceira', next_scheduled_date: null },
      { theme_id: 'Pré-eclâmpsia', theme_name: 'Pré-eclâmpsia', theme_weight: 'A', category_id: 'Ginecologia e Obstetrícia', category_name: 'Ginecologia e Obstetrícia', total_questions_done: 28, total_questions_correct: 21, overall_accuracy: 75, current_stage: 'quarta', next_scheduled_date: null },
    ]);
    return json({
      summary: { total_themes: 15, total_evaluated: 14, total_insufficient_data: 1, critico: crit.length, prioritario: prio.length, suporte_secundario: sup.length, min_questions: 10 },
      levels: [
        { key: 'critico', title: 'Nível Crítico', subtitle: 'URGÊNCIA MÁXIMA', description: 'Temas de alta/média prevalência com desempenho perigoso. Se não corrigir, comprometem a aprovação.', suggested_action: 'Pare e faça uma revisão teórica e aumente o número de questões; faça em uma RP extra isolada.', count: crit.length, page: 1, page_size: 6, total_pages: 1, themes: crit },
        { key: 'prioritario', title: 'Nível Prioritário', subtitle: 'MARGEM DE APROVAÇÃO', description: 'Temas importantes ainda abaixo da meta segura. Consolidar agora garante pontos decisivos.', suggested_action: 'Aumente o volume de questões na próxima revisão agendada e revise os erros recorrentes.', count: prio.length, page: 1, page_size: 6, total_pages: 1, themes: prio },
        { key: 'suporte_secundario', title: 'Suporte Secundário', subtitle: 'MANUTENÇÃO', description: 'Temas em evolução estável que pedem manutenção no ritmo das revisões espaçadas.', suggested_action: 'Mantenha o calendário normal de revisões espaçadas.', count: sup.length, page: 1, page_size: 6, total_pages: 1, themes: sup },
      ],
    });
  }
  if (p === '/themes/') {
    const id = url.searchParams.get('user') ?? '';
    if (id && !atende(id)) return json({ error: 'Você não atende este aluno.' }, 403);
    const busca = (url.searchParams.get('name') ?? '').trim().toLowerCase();
    const cat = url.searchParams.get('category_id') ?? '';
    const peso = url.searchParams.get('weight') ?? '';
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1));
    const pageSize = Math.max(1, Number(url.searchParams.get('page_size') ?? 10));
    const base = [
      { id: 'Sepse', name: 'Sepse', category_id: 'Clínica Médica', weight: 'A' },
      { id: 'Arritmias', name: 'Arritmias', category_id: 'Clínica Médica', weight: 'A' },
      { id: 'Pneumonia', name: 'Pneumonia', category_id: 'Clínica Médica', weight: 'B' },
      { id: 'Trauma', name: 'Trauma', category_id: 'Cirurgia', weight: 'A' },
      { id: 'Apendicite', name: 'Apendicite', category_id: 'Cirurgia', weight: 'B' },
      { id: 'Bronquiolite', name: 'Bronquiolite', category_id: 'Pediatria', weight: 'B' },
      { id: 'Pré-eclâmpsia', name: 'Pré-eclâmpsia', category_id: 'Ginecologia e Obstetrícia', weight: 'A' },
    ].map(t => ({ ...t, user_id: id || 'a-rafael', created_at: iso(400), updated_at: iso(10) }));
    const filtrados = base.filter(t => (!busca || t.name.toLowerCase().includes(busca)) && (!cat || t.category_id === cat) && (!peso || t.weight === peso));
    const totalPages = Math.max(1, Math.ceil(filtrados.length / pageSize));
    const fatia = filtrados.slice((page - 1) * pageSize, page * pageSize);
    return json({ data: fatia, meta: { count: filtrados.length, has_next: page < totalPages, has_previous: page > 1, page, page_size: pageSize, total_pages: totalPages } });
  }
  const ctxMock = { quem, alunos: ALUNOS, nomeDoMentor, atende, escopo, json, agora: Date.now() };
  if (p === '/revision/schedules/') {
    const id = url.searchParams.get('user_id') ?? '';
    if (id && !atende(id)) return json({ error: 'Você não atende este aluno.' }, 403);
    const pendingOnly = url.searchParams.get('pending_only') === 'true';
    const lista = revisoesDoAlunoNoMock(ctxMock, id || 'a-rafael', pendingOnly);
    return json(lista);
  }
  const sug = p.match(/^\/revision\/schedules\/([^/]+)\/suggestion\/$/);
  if (sug && metodo === 'PATCH') {
    const b = JSON.parse(String(init.body ?? '{}')) as { suggested_questions?: number | null };
    const atualizado = sugerirNoMock(ctxMock, sug[1]!, b.suggested_questions ?? null);
    if (!atualizado) return json({ error: 'Agendamento de revisão não encontrado' }, 404);
    return json(atualizado);
  }
  if (p === '/revision/planner-items/') {
    if (metodo === 'GET') {
      const id = url.searchParams.get('user_id') ?? 'a-rafael';
      if (!atende(id)) return json({ error: 'Você não atende este aluno.' }, 403);
      const start = url.searchParams.get('start') ?? '';
      const end = url.searchParams.get('end') ?? '';
      const lista = (plannerMock[id] ?? []).filter(i => {
        const ref = i.scheduled_date ?? (i as { suggested_week_start?: string | null }).suggested_week_start ?? '';
        return (!start || ref >= start) && (!end || ref <= end);
      });
      return json({ items: lista });
    }
    if (metodo === 'POST') {
      const b = JSON.parse(String(init.body ?? '{}')) as {
        student_id?: string; kind: string; title: string;
        scheduled_date?: string | null; suggested_week_start?: string | null;
        estimated_minutes?: number | null; notes?: string;
        video_id?: string | null; exam_id?: string | null;
        category_id?: string | null; theme_tag?: string;
      };
      const id = b.student_id || 'a-rafael';
      if (!atende(id)) return json({ error: 'Você não atende este aluno.' }, 403);
      const novo = {
        id: `pl-${Date.now()}`, user_id: id, kind: b.kind, title: b.title,
        scheduled_date: b.scheduled_date ?? null, suggested_week_start: b.suggested_week_start ?? null,
        estimated_minutes: b.estimated_minutes ?? null,
        completed: false, completed_at: null, notes: b.notes ?? '', source: 'mentor' as const,
        created_by_id: quem.user, video_id: b.video_id ?? null, exam_id: b.exam_id ?? null,
        category_id: b.category_id ?? null, theme_tag: b.theme_tag ?? '',
        thumbnail_url: b.video_id ? 'https://placehold.co/320x180/0f293a/e2f1f8?text=Videoaula' : null,
      };
      plannerMock[id] = [...(plannerMock[id] ?? []), novo];
      return json(novo, 201);
    }
  }
  if (p === '/revision/planner-catalog/' && metodo === 'GET') {
    const id = url.searchParams.get('user_id') ?? 'a-rafael';
    if (id !== quem.user && !atende(id)) return json({ error: 'Você não atende este aluno.' }, 403);
    const kind = url.searchParams.get('kind') ?? 'aula';
    const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
    const catalogoPorTipo: Record<string, Array<Record<string, unknown>>> = {
      aula: [
        { id: 'vid-1', kind: 'aula', title: 'Ventilação Mecânica — Modos Básicos', subtitle: 'Clínica Médica · Terapia Intensiva', duration_minutes: 51, thumbnail_url: 'https://placehold.co/320x180/0f293a/e2f1f8?text=Ventilacao+Mecanica', video_id: 'vid-1', exam_id: null, category_id: 'cat-cm', theme_tag: 'Ventilação Mecânica', theme_id: null },
        { id: 'vid-2', kind: 'aula', title: 'Glomerulopatias na Infância', subtitle: 'Pediatria · Nefrologia Pediátrica', duration_minutes: 38, thumbnail_url: 'https://placehold.co/320x180/0f293a/e2f1f8?text=Glomerulopatias', video_id: 'vid-2', exam_id: null, category_id: 'cat-ped', theme_tag: 'Glomerulopatias na Infância', theme_id: null },
      ],
      simulado: [
        { id: 'ex-1', kind: 'simulado', title: 'Simulado Geral ENARE 2026', subtitle: '120 min · Simulado da plataforma', duration_minutes: 120, thumbnail_url: null, video_id: null, exam_id: 'ex-1', category_id: null, theme_tag: '', theme_id: null },
      ],
      flashcard: [
        { id: 'fc-1', kind: 'flashcard', title: 'Cardiologia — Arritmias e IC', subtitle: 'Baralho da plataforma', duration_minutes: 25, thumbnail_url: null, video_id: null, exam_id: null, category_id: null, theme_tag: 'Cardiologia', theme_id: null },
      ],
      tema: [
        { id: 'tm-1', kind: 'tema', title: 'Pré-eclâmpsia e Eclâmpsia', subtitle: 'GO · Catálogo da plataforma', duration_minutes: 45, thumbnail_url: null, video_id: null, exam_id: null, category_id: 'cat-go', theme_tag: 'Pré-eclâmpsia', theme_id: null },
      ],
    };
    const base = catalogoPorTipo[kind] ?? catalogoPorTipo.tema ?? [];
    const filtrados = q ? base.filter(x => String(x.title).toLowerCase().includes(q) || String(x.subtitle).toLowerCase().includes(q)) : base;
    return json({ kind, student_id: id, items: filtrados });
  }
  const plDetail = p.match(/^\/revision\/planner-items\/([^/]+)\/$/);
  if (plDetail) {
    const itemId = plDetail[1]!;
    for (const [uid, lista] of Object.entries(plannerMock)) {
      const idx = lista.findIndex(x => x.id === itemId);
      if (idx === -1) continue;
      if (!atende(uid)) return json({ error: 'Sem permissão.' }, 403);
      if (metodo === 'PATCH') {
        const b = JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>;
        const atualizado = {
          ...lista[idx]!,
          ...b,
          completed_at: b.completed === true ? new Date().toISOString() : b.completed === false ? null : lista[idx]!.completed_at,
        };
        lista[idx] = atualizado;
        return json(atualizado);
      }
      if (metodo === 'DELETE') {
        lista.splice(idx, 1);
        return json(undefined, 204);
      }
    }
    return json({ error: 'Atividade não encontrada.' }, 404);
  }
  if (p === '/revision/planner-weeks/' && metodo === 'GET') {
    const id = url.searchParams.get('user_id') ?? quem.user;
    if (id !== quem.user && !atende(id)) return json({ error: 'Você não atende este aluno.' }, 403);
    const weekStart = url.searchParams.get('week_start') ?? new Date().toISOString().slice(0, 10);
    const mentorCount = (plannerMock[id] ?? []).filter(x => x.source === 'mentor').length;
    return json({
      user_id: id,
      week_start: weekStart,
      has_mentor_plan: mentorCount > 0,
      mentor_items_count: mentorCount,
      confirmed: mentorCount > 0 && id !== 'a-rafael',
      confirmed_at: mentorCount > 0 && id !== 'a-rafael' ? iso(4) : null,
      notes: '',
    });
  }
  if (p === '/revision/schedules/adaptive-snapshots/' && metodo === 'GET') {
    const id = url.searchParams.get('user_id') ?? quem.user;
    if (id !== quem.user && !atende(id)) return json({ error: 'Você não atende este aluno.' }, 403);
    return json({
      snapshots: [
        {
          id: `snap-${id}-1`,
          schedule_id: 'sched-1',
          theme_name: 'Síndromes Hipertensivas na Gestação',
          rp_label: 'RP2',
          exam_id: 'exam-adapt-1',
          attempt_id: 'att-adapt-1',
          attempt_finished: true,
          attempt_score: 75,
          algorithm_version: 'motor_adaptativo_v1',
          n_requested: 20,
          total_questions: 20,
          vagas_planejadas: { A: 12, B: 6, C: 2 },
          subtemas: [
            {
              subtema_id: 'Pré-eclâmpsia grave',
              n: 10,
              m: 4,
              q: 0.42,
              f: 0.55,
              c: 14,
              inr: 78.4,
              inr_anterior: 84.1,
              delta_inr: -5.7,
              multiplicador_efetivo: 1.5,
              evidencia_insuficiente: false,
            },
            {
              subtema_id: 'Síndrome HELLP',
              n: 6,
              m: 2,
              q: 0.65,
              f: 0.7,
              c: 8,
              inr: 46.2,
              inr_anterior: 52.0,
              delta_inr: -5.8,
              multiplicador_efetivo: 1.2,
              evidencia_insuficiente: false,
            },
            {
              subtema_id: 'Eclâmpsia',
              n: 4,
              m: 0,
              q: 0.78,
              f: null,
              c: 4,
              inr: 28.5,
              inr_anterior: null,
              delta_inr: null,
              multiplicador_efetivo: 1.0,
              evidencia_insuficiente: true,
            },
          ],
          itens_auditoria: [
            { question_id: 'q-1', subtema_id: 'Pré-eclâmpsia grave', bloco: 'A', motivo: 'inedita_subtema_prioritario' },
            { question_id: 'q-2', subtema_id: 'Síndrome HELLP', bloco: 'B', motivo: 'reforco_errada_14d' },
            { question_id: 'q-3', subtema_id: 'Eclâmpsia', bloco: 'C', motivo: 'manutencao_antiga' },
          ],
          created_at: iso(18),
        },
      ],
    });
  }
  if (p === '/questionary/') {
    const id = url.searchParams.get('user_id') ?? '';
    if (id && !atende(id)) return json({ error: 'Você não atende este aluno.' }, 403);
    return json([{
      id: `q-${id}`,
      current_year: id === 'a-rafael' ? 'sixth_year' : 'degree',
      institutes: id === 'a-rafael' ? ['USP', 'UNIFESP', 'ENARE'] : ['SES-PE', 'UPE', 'ENARE'],
      especialties: id === 'a-rafael' ? ['Clínica Médica', 'Cardiologia'] : ['Pediatria', 'Cirurgia Geral'],
      created_at: iso(1500), updated_at: iso(1500),
    }]);
  }
  if (FEATURES.acompanhamento) {
    const r = responderAcompanhamento(ctxMock, p, metodo, url, init);
    if (r) return r;
  }
  return json({ detail: `Mock sem rota: ${metodo} ${p}` }, 404);
}

export function instalarApiFalsa() {
  const original = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    return url.href.startsWith(API_BASE_URL) ? responder(url, init) : original(input, init);
  };
  console.info('[portal] API falsa ligada (VITE_MOCK_API=true). Nada sai para o servidor.');
}
