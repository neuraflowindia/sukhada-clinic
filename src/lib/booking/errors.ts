/* errors.ts — every refusal of the booking system, and what the visitor meets (plan §4.7).
   "Nothing was booked" is said only where that is certain: the booking system refused outright, or a look-up said so.
   When the outcome of a try is not known the booking system's own memory of the try is asked first (flow.ts `settle`). */
import type { BookingError } from './engine.ts';

export type Meets =
  | { to: 'closed' }
  /** back on the times: the time went to someone else, or has passed */
  | { to: 'times'; why: 'taken' | 'gone' | 'option' }
  /** the fee or the terms are not what the visitor saw */
  | { to: 'changed' }
  /** the booking session ended: start it again and repeat, once, without a word */
  | { to: 'again' }
  /** stays on the details, with this line */
  | { to: 'details'; word: string };

const TABLE: Record<string, Meets> = {
  intake_closed: { to: 'closed' },
  booking_disabled: { to: 'closed' },
  booking_unavailable: { to: 'closed' },
  page_unavailable: { to: 'closed' },
  booking_activation_changed: { to: 'again' },
  context_expired: { to: 'again' },
  request_conflict: { to: 'again' },
  time_unavailable: { to: 'times', why: 'taken' },
  invalid_time: { to: 'times', why: 'gone' },
  service_unavailable: { to: 'times', why: 'option' },
  option_unavailable: { to: 'times', why: 'option' },
  meeting_required: { to: 'times', why: 'option' },
  meeting_unavailable: { to: 'times', why: 'option' },
  promise_changed: { to: 'changed' },
  quote_changed: { to: 'changed' },
  phone_code_required: { to: 'changed' },
  invalid_details: { to: 'details', word: 'errors.details' },
  invalid_request: { to: 'details', word: 'errors.details' },
  guardian_required: { to: 'details', word: 'errors.details' },
  preparation_required: { to: 'details', word: 'errors.details' },
  rate_limited: { to: 'details', word: 'errors.many' },
  please_wait: { to: 'details', word: 'errors.many' },
  code_wait: { to: 'details', word: 'errors.many' },
  code_sends_used: { to: 'details', word: 'errors.many' },
  code_tries_used: { to: 'details', word: 'errors.many' },
  turnstile_required: { to: 'details', word: 'errors.ours' },
  turnstile_unavailable: { to: 'details', word: 'errors.ours' },
};

export const meets = (e: unknown): Meets => TABLE[(e as BookingError).code] ?? { to: 'details', word: 'errors.other' };
export const codeOf = (e: unknown): string => (e as Partial<BookingError>).code ?? '';
export const statusOf = (e: unknown): number => (e as Partial<BookingError>).status ?? 0;
