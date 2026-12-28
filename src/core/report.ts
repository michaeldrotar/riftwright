/** What the live site counts about play, without cookies. The README lists it, and the privacy page tells players. Never a name, a save or anything typed. */
type Facts = Record<string, string | number | boolean | string[] | undefined>;
const page = globalThis as { counts?: { push(event: [string, Facts]): unknown }; counting?: () => Facts };

export const report = (event: string, facts: Facts = {}) => { (page.counts ??= [] as [string, Facts][]).push([event, facts]); };
/** What to add to the time played, asked for when the player leaves. */
export const reportLeaving = (facts: () => Facts) => { page.counting = facts; };
