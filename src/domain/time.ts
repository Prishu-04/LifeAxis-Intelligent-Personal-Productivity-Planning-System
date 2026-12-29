import { z } from 'zod';

export const instant = z.iso.datetime().refine(value => /T\d{2}:\d{2}:\d{2}/.test(value)).brand<'Instant'>();
export const localDate = z.iso.date().brand<'LocalDate'>();
export type Instant = z.infer<typeof instant>;
export type LocalDate = z.infer<typeof localDate>;

export interface Clock {
  now(): Instant;
}

export interface CalendarContext {
  readonly timezone: string;
  readonly locale: string;
  dateAt(value: Instant): LocalDate;
}
