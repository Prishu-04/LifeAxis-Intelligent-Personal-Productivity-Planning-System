import { z } from 'zod';

export const enums = {
  task_status: z.enum(['inbox', 'todo', 'in_progress', 'blocked', 'done', 'archived']),
  task_priority: z.enum(['p0', 'p1', 'p2', 'p3']),
  block_kind: z.enum(['fixed', 'flexible', 'protected', 'actual']),
  block_status: z.enum(['planned', 'completed', 'cancelled']),
  energy: z.enum(['low', 'normal', 'high']),
  planner_mode: z.enum(['normal', 'exam', 'placement', 'research']),
  topic_status: z.enum(['not_started', 'learning', 'practising', 'mastered', 'revision']),
  attempt_kind:z.enum(['gate_da','gate_cs','aptitude','dsa']),
  attempt_result: z.enum(['unsolved', 'attempted', 'solved', 'reviewed']),
  attendance_status: z.enum(['present', 'absent', 'excused']),
  focus_status: z.enum(['running', 'paused', 'completed', 'abandoned']),
  goal_status: z.enum(['active', 'paused', 'achieved', 'archived']),
  goal_period: z.enum(['year', 'quarter', 'month', 'week', 'custom']),
  project_status: z.enum(['planned', 'active', 'blocked', 'completed', 'archived']),
  paper_stage: z.enum(['idea', 'literature_review', 'methodology', 'experiments', 'drafting', 'submitted', 'revision', 'accepted', 'published', 'archived']),
  application_stage: z.enum(['shortlisted', 'applying', 'applied', 'assessment', 'interview', 'offer', 'rejected', 'closed']),
  habit_log_state: z.enum(['tracked', 'skipped', 'rest']),
  transaction_kind: z.enum(['income', 'expense', 'transfer_in', 'transfer_out']),
  transport_mode: z.enum(['train', 'flight', 'car', 'bus', 'walk', 'other']),
} as const;

export type EnumMap = { [K in keyof typeof enums]: z.infer<(typeof enums)[K]> };
