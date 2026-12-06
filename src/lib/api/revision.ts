/**
 * Leituras de revisão de um aluno.
 *
 * Duas famílias, e a diferença importa:
 *
 * - `calendar-items` e `students/<id>/resets` checam "quem atende o aluno"
 *   (`pode_acompanhar_aluno`): o mentor lê os da carteira; fora dela, 403.
 * - `evolution`, `priority-themes`, `themes` e `schedules` usam `aluno_alvo`. Até o
 *   commit `226cc1e` do back-end (main), só honravam
 *   `?user_id=` para admin e devolviam ao mentor os dados DELE MESMO, em
 *   silêncio; a partir dele, o mentor lê quem atende e leva 403 fora do ramo. Por
 *   isso só são chamados por admin ou com `VITE_FEATURE_METRICAS_DO_MENTOR`
 *   ligada (depois desse back-end publicado).
 */
import { qs, request, todasAsPaginas } from '@/lib/http';

export interface ItemDoCalendario {
  kind: 'isolated_revision' | 'registered_simulado'; id: string; date: string; occurred_at: string;
  title: string; theme_id: string | null; category_name: string | null;
  questions_total: number; questions_correct: number; accuracy_percentage: number;
}
export const getItensDoCalendario = (alunoId: string, start: string, end: string) =>
  request<{ timezone: string; start: string; end: string; items: ItemDoCalendario[] }>(`/revision/calendar-items/${qs({ user_id: alunoId, start, end })}`);

export interface Recomeco { id: string; reset_at: string; themes_restarted: number; schedules_pending_removed: number; mentor_suggestions_removed: number }
export const getRecomecos = (alunoId: string) => request<{ results: Recomeco[] }>(`/revision/students/${alunoId}/resets/`);

// ---- só admin hoje (ou para o mentor, com o back-end do commit 226cc1e no ar) ----
export interface ContatoDaRevisao {
  id: string; contact_type: string; contact_date: string; questions_done: number; questions_correct: number;
  accuracy_percentage: number; notes?: string;
}
export interface TemaDaEvolucao {
  theme_id: string; theme_name: string; theme_weight?: string; category_id?: string; category_name: string;
  total_contacts?: number; total_questions_done: number; total_questions_correct: number; overall_accuracy: number;
  current_stage: string; next_scheduled_date?: string | null; contacts: ContatoDaRevisao[];
}
export interface ResumoDaEvolucao { total_themes: number; total_questions_done: number; total_questions_correct: number; overall_accuracy: number; total_schedules_completed: number; total_schedules_pending: number }
export interface Evolucao { summary: ResumoDaEvolucao; temas: TemaDaEvolucao[] }

interface PaginaDaEvolucao { summary: ResumoDaEvolucao; results: TemaDaEvolucao[]; total_pages?: number }

/** Toda a evolução do aluno (50 temas por página é o teto do servidor; para em 20 páginas). */
export async function getEvolucao(alunoId: string): Promise<Evolucao> {
  let resumo: ResumoDaEvolucao | null = null;
  const temas = await todasAsPaginas<TemaDaEvolucao>(async p => {
    const r = await request<PaginaDaEvolucao>(`/revision/evolution/${qs({ user_id: alunoId, page: p, page_size: 50 })}`);
    if (p === 1) resumo = r.summary;
    return { itens: r.results ?? [], temProxima: p < (r.total_pages ?? 1) };
  });
  return { summary: resumo ?? { total_themes: 0, total_questions_done: 0, total_questions_correct: 0, overall_accuracy: 0, total_schedules_completed: 0, total_schedules_pending: 0 }, temas };
}

export type ChaveDePrioridade = 'critico' | 'prioritario' | 'suporte_secundario';

export interface TemaPrioritario {
  theme_id: string; theme_name: string; theme_weight?: string; category_id?: string | null; category_name: string;
  total_questions_done: number; total_questions_correct?: number; overall_accuracy: number;
  current_stage?: string; next_scheduled_date?: string | null;
}
export interface NivelDePrioridade {
  key: ChaveDePrioridade; title: string; subtitle?: string; description?: string; suggested_action?: string;
  count: number; page?: number; page_size?: number; total_pages?: number; themes: TemaPrioritario[];
}
export interface ResumoDePrioridade {
  total_themes?: number; total_evaluated: number; total_insufficient_data?: number;
  critico: number; prioritario: number; suporte_secundario: number; min_questions?: number;
}
export interface MatrizDePrioridade { summary: ResumoDePrioridade; levels: NivelDePrioridade[] }
export interface FiltrosDePrioridade {
  name?: string; category_id?: string;
  critico_page?: number; prioritario_page?: number; suporte_secundario_page?: number;
}
export const getTemasPrioritarios = (alunoId: string, filtros?: FiltrosDePrioridade) =>
  request<MatrizDePrioridade>(`/revision/priority-themes/${qs({
    user_id: alunoId,
    name: filtros?.name || undefined,
    category_id: filtros?.category_id || undefined,
    critico_page: filtros?.critico_page,
    prioritario_page: filtros?.prioritario_page,
    suporte_secundario_page: filtros?.suporte_secundario_page,
  })}`);

export interface TemaDaRevisao {
  id: string; user_id: string; category_id: string; name: string; weight: string;
  created_at: string; updated_at: string;
}
export interface PaginaDeTemas {
  data: TemaDaRevisao[];
  meta: { count: number; has_next: boolean; has_previous: boolean; page: number; page_size: number; total_pages: number };
}
export interface FiltrosDeTemas { name?: string; category_id?: string; weight?: string; page?: number; page_size?: number }
export const getTemasDoAluno = (alunoId: string, filtros?: FiltrosDeTemas) =>
  request<PaginaDeTemas>(`/themes/${qs({
    user: alunoId,
    page: filtros?.page ?? 1,
    page_size: filtros?.page_size ?? 10,
    name: filtros?.name || undefined,
    category_id: filtros?.category_id || undefined,
    weight: filtros?.weight || undefined,
  })}`);

export interface Agendamento {
  id: string; theme_id?: string; theme_name: string; category_name?: string | null; stage: string;
  scheduled_date: string; completed: boolean; completed_at?: string | null;
  suggested_questions?: number | null; rescheduled_count?: number;
}
export const getAgendamentos = (alunoId: string, pendingOnly = false) =>
  request<Agendamento[]>(`/revision/schedules/${qs({ user_id: alunoId, pending_only: pendingOnly ? 'true' : undefined })}`);
export const getAgendamentosPendentes = (alunoId: string) => getAgendamentos(alunoId, true);

/** Define ou limpa (`null`) a sugestão de questões do mentor para uma revisão. */
export const definirSugestaoDeQuestoes = (scheduleId: string, suggestedQuestions: number | null) =>
  request<Agendamento>(`/revision/schedules/${scheduleId}/suggestion/`, {
    method: 'PATCH', body: JSON.stringify({ suggested_questions: suggestedQuestions }),
  });

// ---- questionário de perfil do aluno ----
export interface QuestionarioDoAluno {
  id: string; institutes: string[]; especialties: string[]; current_year: string; created_at: string; updated_at: string;
}
export const getQuestionario = (alunoId: string) =>
  request<QuestionarioDoAluno[]>(`/questionary/${qs({ user_id: alunoId })}`);


// ---- Elite Planner (atividades planejadas além de RP) ----
export type TipoItemPlanner =
  | 'tema'
  | 'aula'
  | 'revisao_teorica'
  | 'simulado'
  | 'flashcard'
  | 'prova_integra'
  | 'estudo_livre';

export interface ItemDoPlanner {
  id: string;
  user_id: string;
  kind: TipoItemPlanner;
  title: string;
  scheduled_date: string | null;
  suggested_week_start?: string | null;
  estimated_minutes: number | null;
  completed: boolean;
  completed_at: string | null;
  notes: string;
  source: 'aluno' | 'mentor';
  created_by_id: string | null;
  video_id: string | null;
  exam_id: string | null;
  category_id?: string | null;
  theme_tag?: string;
  thumbnail_url?: string | null;
}

export interface ItemCatalogoPlanner {
  id: string;
  kind: TipoItemPlanner;
  title: string;
  subtitle: string;
  duration_minutes: number;
  thumbnail_url: string | null;
  video_id: string | null;
  exam_id: string | null;
  category_id: string | null;
  theme_tag: string;
  theme_id: string | null;
}

export interface CriarItemDoPlannerPayload {
  student_id: string;
  kind: TipoItemPlanner;
  title: string;
  scheduled_date?: string | null;
  suggested_week_start?: string | null;
  estimated_minutes?: number | null;
  notes?: string;
  video_id?: string | null;
  exam_id?: string | null;
  category_id?: string | null;
  theme_tag?: string;
  theme_ids?: string[];
}

export interface AtualizarItemDoPlannerPayload {
  kind?: TipoItemPlanner;
  title?: string;
  scheduled_date?: string;
  estimated_minutes?: number | null;
  notes?: string;
  completed?: boolean;
}

export async function getItensDoPlanner(alunoId: string, start: string, end: string): Promise<ItemDoPlanner[]> {
  try {
    const r = await request<{ items?: ItemDoPlanner[] }>(`/revision/planner-items/${qs({ user_id: alunoId, start, end })}`);
    return Array.isArray(r?.items) ? r.items : [];
  } catch {
    return [];
  }
}

export const criarItemDoPlanner = (payload: CriarItemDoPlannerPayload) =>
  request<ItemDoPlanner>('/revision/planner-items/', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const atualizarItemDoPlanner = (itemId: string, payload: AtualizarItemDoPlannerPayload) =>
  request<ItemDoPlanner>(`/revision/planner-items/${itemId}/`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });

export const removerItemDoPlanner = (itemId: string) =>
  request<void>(`/revision/planner-items/${itemId}/`, { method: 'DELETE' });

export async function getCatalogoPlannerDoAluno(
  alunoId: string,
  kind: TipoItemPlanner,
  q = '',
): Promise<ItemCatalogoPlanner[]> {
  try {
    const r = await request<{ items?: ItemCatalogoPlanner[] }>(
      `/revision/planner-catalog/${qs({ user_id: alunoId, kind, q: q.trim() || undefined })}`,
    );
    return Array.isArray(r?.items) ? r.items : [];
  } catch {
    return [];
  }
}

export interface StatusSemanaPlanner {
  user_id: string;
  week_start: string;
  has_mentor_plan: boolean;
  mentor_items_count: number;
  confirmed: boolean;
  confirmed_at: string | null;
  notes: string;
}

export async function getStatusSemanaPlanner(
  alunoId: string,
  weekStart: string,
): Promise<StatusSemanaPlanner | null> {
  try {
    return await request<StatusSemanaPlanner>(
      `/revision/planner-weeks/${qs({ user_id: alunoId, week_start: weekStart })}`,
    );
  } catch {
    return null;
  }
}

// ---- Supervisão do Motor Adaptativo de RPs (INR anterior → atual) ----
export interface MetricaSubtemaInr {
  subtema_id: string;
  n: number;
  m: number;
  q: number;
  f: number | null;
  c: number;
  inr: number;
  inr_anterior: number | null;
  delta_inr: number | null;
  multiplicador_efetivo: number;
  evidencia_insuficiente: boolean;
}

export interface ItemAuditoriaAdaptativa {
  question_id: string;
  subtema_id: string;
  bloco: string;
  motivo: string;
}

export interface SnapshotAdaptativoRp {
  id: string;
  schedule_id: string;
  theme_name: string;
  rp_label: string;
  exam_id: string | null;
  attempt_id: string | null;
  attempt_finished: boolean;
  attempt_score: number | null;
  algorithm_version: string;
  n_requested: number;
  total_questions: number;
  vagas_planejadas: Record<string, number>;
  subtemas: MetricaSubtemaInr[];
  itens_auditoria: ItemAuditoriaAdaptativa[];
  created_at: string | null;
}

export async function getSnapshotsAdaptativos(
  alunoId: string,
  limit = 6,
): Promise<SnapshotAdaptativoRp[]> {
  try {
    const r = await request<{ snapshots?: SnapshotAdaptativoRp[] }>(
      `/revision/schedules/adaptive-snapshots/${qs({ user_id: alunoId, limit })}`,
    );
    return Array.isArray(r?.snapshots) ? r.snapshots : [];
  } catch {
    return [];
  }
}
