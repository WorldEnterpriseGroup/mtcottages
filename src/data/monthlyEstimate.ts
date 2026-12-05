/**
 * The monthly-cost estimator on /stays/monthly/ (#78). It multiplies an
 * owner-confirmed monthly rate (src/data/terms.json, status "confirmed") by a
 * stay length and never estimates from a published guide or an unconfirmed
 * rate. The form is a plain GET to the stay form, so without JavaScript it is
 * a link that carries the home and stay length; with JavaScript it also shows
 * the estimate.
 */
import { cottages } from "./site";
import { cardTerms, confirmedMonthlyRate } from "./terms";

/**
 * Stay lengths the estimator offers. `duration` is the stay form's own
 * "How long might you stay?" option (infra/azure/apply-proxy/index.html), which
 * the form pre-selects from the `duration` URL parameter.
 */
export const estimateLengths = [
  { months: 1, label: "1 month", duration: "One to three months" },
  { months: 2, label: "2 months", duration: "One to three months" },
  { months: 3, label: "3 months", duration: "One to three months" },
  { months: 6, label: "6 months", duration: "Three to twelve months" },
  { months: 9, label: "9 months", duration: "Three to twelve months" },
  { months: 12, label: "12 months", duration: "A year or more" },
] as const;

export const defaultEstimateMonths = 3;

export type EstimateHome = {
  id: string;
  name: string;
  /** Dollars a month, only when the owner confirmed it; otherwise no estimate. */
  rate: number | null;
  /** "Available now", "Available June 10, 2027" or "Dates on inquiry". */
  available: string;
};

export const estimateHomes = (today: Date = new Date()): EstimateHome[] =>
  cottages.map((cottage) => ({
    id: cottage.id,
    name: cottage.name,
    rate: confirmedMonthlyRate(cottage.id),
    available: cardTerms(cottage.id, today).available,
  }));

const dollars = (value: number) => `$${value.toLocaleString("en-US")}`;

/**
 * The sentence the estimator shows. Every home and length is rendered at build
 * time (estimateTable) and the page script only picks one, so the browser never
 * computes a price of its own.
 */
export function estimateText(home: Pick<EstimateHome, "name" | "rate" | "available">, months: number): string {
  if (home.rate === null) {
    return `${home.name} has no confirmed monthly rate yet, so there is no estimate. Send your dates and we confirm its rate.`;
  }
  const length = months === 1 ? "1 month" : `${months} months`;
  return `${home.name}: ${dollars(home.rate)} a month for ${length} is about ${dollars(home.rate * months)}, utilities included. ${home.available}.`;
}

/** Every estimate sentence, by home id and then by months, for the page script. */
export const estimateTable = (homes: EstimateHome[]): Record<string, Record<string, string>> =>
  Object.fromEntries(homes.map((home) => [home.id, Object.fromEntries(estimateLengths.map((length) => [String(length.months), estimateText(home, length.months)]))]));
