/** JSON shapes printed by the `steno` command. */

export interface ListenState {
  listening: boolean;
  app_running: boolean;
}

export interface MeetingItem {
  id: string;
  title: string;
  started_at: string;
  ended_at: string | null;
  status: string;
  project_id: number | null;
  tags: string[];
  has_report: boolean;
}

export interface MeetingPage {
  meetings: MeetingItem[];
  next_offset: number | null;
}

export interface Project {
  id: number;
  name: string;
  archived: boolean;
  context: string;
  meeting_count: number;
  open_actions: number;
  last_meeting_at: string | null;
  next_meeting_at: string | null;
}

export interface ProjectList {
  projects: Project[];
}

export interface SearchMeeting {
  id: string;
  title: string;
  started_at: string;
  snippet: string;
  tags: string[];
}

export interface SearchResult {
  meetings: SearchMeeting[];
  hits: unknown[];
}

export interface MeetingDetail {
  meeting: {
    id: string;
    title: string;
    started_at: string;
    ended_at: string | null;
    status: string;
    project_id: number | null;
  };
  speakers: { label: string; display_name: string | null }[];
  decisions: { id: number; text: string }[];
  actions: { id: number; owner: string | null; text: string; due: string | null; status: string }[];
}

export interface Report {
  id: string;
  version?: number;
  correlated?: boolean;
  markdown: string | null;
  message?: string;
}

export interface TranscriptSegment {
  speaker: string;
  text: string;
  ts: string;
}

export interface TranscriptPage {
  id: string;
  segments: TranscriptSegment[];
  next_offset: number | null;
  total: number;
}
