/* The words, doctors and switches the server hands the booking screens, built from the site's real files by the site's own code
   (data.ts): a test reads what a patient reads. */
import { bookingData } from '../../../src/components/parts/booking/data.ts';
import type { BookingData, Lang } from '../../../src/components/parts/booking/types.ts';
import { serializeOverrides, type DevOverrides } from '../../../src/lib/dev-overrides.ts';
import { getSiteState } from '../../../src/lib/site-state.ts';

/** `change`: other switches or another youngest age, set the way the review panel sets them. */
export async function siteWords(lang: Lang = 'en', change: DevOverrides = {}): Promise<BookingData> {
  const site = await getSiteState({
    url: new URL(`${lang === 'en' ? '' : `/${lang}`}/book`, location.origin),
    cookies: { get: () => ({ value: serializeOverrides(change) }) },
  });
  return bookingData(site);
}
