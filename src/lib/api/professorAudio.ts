/**
 * Recados em áudio do professor/mentor por área de um simulado do aluno.
 * Endpoints no elite-med-back-end aceitam quem atende o aluno (mentor/submentor) ou admin.
 */
import { qs, request } from '@/lib/http';

export interface AudioDoProfessor {
  id: string;
  area: string;
  audio_url: string;
  duration_seconds: number;
  uploaded_by_name: string | null;
  created_at: string;
}

export interface ListaDeAudiosDoProfessor {
  areas: string[];
  audios: AudioDoProfessor[];
}

export const listarAudiosDoProfessor = (examId: string, alunoId: string) =>
  request<ListaDeAudiosDoProfessor>(`/exams/${examId}/professor-audios/${qs({ student_id: alunoId })}`);

export function enviarAudioDoProfessor(
  examId: string,
  alunoId: string,
  area: string,
  blob: Blob,
  duracaoSegundos: number,
  nomeArquivo?: string,
) {
  const corpo = new FormData();
  corpo.append('student_id', alunoId);
  corpo.append('area', area);
  corpo.append('duration_seconds', String(Math.max(1, Math.round(duracaoSegundos))));
  corpo.append('audio', blob, nomeArquivo || `analise-${Date.now()}.webm`);
  return request<AudioDoProfessor>(`/exams/${examId}/professor-audios/`, {
    method: 'POST',
    body: corpo,
  });
}

export const apagarAudioDoProfessor = (examId: string, audioId: string) =>
  request<void>(`/exams/${examId}/professor-audios/${audioId}/`, { method: 'DELETE' });
