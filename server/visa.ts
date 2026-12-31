/** Lines that describe the work, such as "Manage visa applications", rather than what the employer offers. */
const DUTY =
  /^\W*(support(?! (with|for|you|to))|manag|partner|collaborat|assist(?!ance)|coordinat|overse|lead|own|execut|experience|expert|familiar|knowledge|prior|responsib|handl|process|advis|develop|plan|act|hold|build|ensur|review|understanding|strong|proven|hands-on|deep|maintain|prepar|conduct|driv|serve|track|monitor|help (customers|clients|the|our)|you will|you.ll (be|manage|support|own|lead))/i;
const TOPIC = /\b(visas?|immigration|work permits?|sponsorship|sponsor|right to work|work authori[sz]ation|authori[sz]ed to work)\b/i;
const CARD = /\b(visa|mastercard)\s*(card|direct|rules?|network|,|&|and mastercard|or mastercard)|mastercard|chargeback/i;

const OFFERS = [
  /\b(visas?|work permits?|immigration)\b[^.!?]{0,30}\b(sponsorship|support|assistance|help)\b/i,
  /\b(we|can|will|also|happy to|able to|company)\b[^.!?]{0,40}\bsponsor\b[^.!?]{0,30}\b(visas?|work permits?)/i,
  /\b(get|help|support|assist|provide|provided|offer|cover)\b[^.!?]{0,60}\b(visas?|work permits?|visa sponsorship)\b/i,
  /\boffer(s|ing)? (?:\w+ )?sponsorship\b/i,
  /\bskilled worker sponsorship\b[^.!?]{0,60}\bwelcome\b/i,
  /\brelocation\b[^.!?]{0,90}\b(visas?|work permits?)\b/i,
];
const REFUSAL =
  /\b(not|unable|cannot|can.?t|don.?t|doesn.?t|won.?t|isn.?t|aren.?t|without|no|never|neither|nor|unfortunately)\b/i;
/** Asking for papers someone already holds is not an offer, whatever else the sentence mentions. */
const ALREADY = /\b(must|need to|required? to|should|only)\b[^.!?]{0,60}\b(have|hold|possess|be)\b[^.!?]{0,60}\b(right to work|visa|work permit|authori[sz])|(existing|valid|current) (right to work|work permit|visa)/i;
/** "We can't do it for every role" still leaves the offer standing. */
const PARTIAL = /\b(every|all) (role|candidate|position|case|applicant)/i;

/** Adverts for people who are already there, whatever the employer could do. */
const LOCALS =
  /\b(uae nationals?|emirati[sz]?|emirati[sz]ation|(must|should) (already )?(be|live|reside) (currently )?(based |living |located )?in (the )?(uae|dubai|abu dhabi|netherlands)|(currently|already) (based|living|residing|located) in (the )?(uae|dubai|abu dhabi|netherlands)|local candidates only)\b/i;

/**
 * "offers" only when the advert itself offers help with a visa or work permit and nowhere refuses it.
 * Adverts mention visas far more often to say no, or to mean the card company.
 */
export function visaStance(advert: string, location = ''): 'offers' | 'refuses' | 'silent' {
  let offered = false;
  let papers = LOCALS.test(advert);
  for (const raw of advert.split(/(?<=[.!?])\s+|\n+/)) {
    const line = raw.trim();
    if (!TOPIC.test(line) || line.length > 700 || CARD.test(line)) continue;
    if (/\b(visas?|sponsor|sponsorship|work permits?)\b/i.test(line) && REFUSAL.test(line) && !PARTIAL.test(line)) return 'refuses';
    // "We can sponsor visas to Germany; for any other country, you need the right to work."
    const only = line.match(/\bvisas? (?:to|for|in) ([A-Z][a-z]+)\b/)?.[1];
    if (only && /other countr|elsewhere|only/i.test(line)) {
      if (!location.includes(only)) return 'refuses';
      offered = true;
      continue;
    }
    if (ALREADY.test(line)) papers = true;
    if (ALREADY.test(line) || DUTY.test(line) || /required to provide|visa sponsorship:$/i.test(line)) continue;
    if (OFFERS.some((o) => o.test(line))) offered = true;
  }
  return offered ? 'offers' : papers ? 'refuses' : 'silent';
}

const HYBRID =
  /\bhybrid[- ](work|role|position|model|schedule|set|environment|policy|basis|approach|office|working)|\b(this is an?|role is|position is) (?:\w+ )?(hybrid|on-?site|office)|\b(\d|one|two|three|four|five)(?:\s?[-–]\s?\d)?\+? (?:days?|x|times)[^.\n]{0,40}\b(in|at|from) (?:the |our |an? )?(?:\w+ )?office|\bin[- ]office \d|\bmust (?:live|reside|be) within (?:commuting|\d+ (?:miles|km))/i;

/** A listing marked remote whose advert still asks for days in an office isn't fully remote. */
export const fullyRemote = (marked: boolean, advert: string, location = '') =>
  marked && !/hybrid|on-?site/i.test(location) && !HYBRID.test(advert);
