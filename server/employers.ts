/**
 * Employers whose careers pages run on Greenhouse. Its job board API is public and needs no key,
 * and every listing is live on the employer's own site. Values are Greenhouse board names.
 */
export const EMPLOYERS =
  'stripe airbnb cloudflare datadog gitlab databricks elastic twilio okta dropbox figma discord reddit pinterest lyft instacart coinbase brex asana airtable twitch roblox epicgames canonical affirm anthropic vercel grafanalabs newrelic pagerduty fastly zscaler toast squarespace duolingo intercom monzo n26 hellofresh deliveroo adyen wise sumup samsara celonis contentful typeform gocardless trustpilot checkr gusto block zoominfo sofi chime moniepoint scaleai waymo oscar flexport peloton voxmedia nextdoor calendly klaviyo verkada rubrik purestorage cultureamp dept tripadvisor faire carta betterment bitgo ripple blockchain wikimedia mozilla khanacademy givedirectly onemedical natera talkspace charliehealth strivehealth wellthy tia parsleyhealth firsthand waymark upwardhealth zocdoc mavenclinic workithealth bondvet modernanimal achievementfirst sweetgreen everlane reformation glossier misfitsmarket thrivemarket doordashusa sohohouseco oneacrefund aclu propublica axios formlabs relativity rocketlab lucidmotors agoda trivago n26 graphcore gsrmarkets nebius careem tamara binance adyen catawiki flowtraders imc traderepublicbank sumup hellofresh celonis wolt flix deliveroo betsson proton jetbrains truecaller gocardless trustpilot jumptrading contentful typeform mirakl algolia dataiku raisin isaraerospace veriff monzo'.split(
    ' '
  );

/**
 * Employers on SmartRecruiters, whose public posting API searches by words and country. They cover hotels,
 * shops, restaurants, building, laboratories, security, transport and public service.
 */
export const SMART_EMPLOYERS =
  'AccorHotel HMGroup Primark GreeneKing Dominos Sodexo Equinox FrasersGroup Epworth Eurofins AbbVie SGS AECOM2 Ramboll3 EgisGroup TurnerTownsend Colliers BoschGroup Continental Wabtec Veolia OceanaGold Averydennison WesternDigital Securitas CityOfNewYork CityofPhiladelphia Deloitte6 Experian NBCUniversal3 Ubisoft2 DeliveryHero Navitas Alten Devoteam Endava Evolution Playtech Tipico Coolblue Boskalis Sixt SopraSteria1 Swissquote Wise Canva Mazars'.split(
    ' '
  );

/** Employers on Ashby, whose public posting API sends whole adverts. */
export const ASHBY_EMPLOYERS =
  'n8n wayve dust photoroom marshmallow deel lovable cohere elevenlabs linear parloa taktile synthesia mollie pleo deepl'.split(' ');

/** Boards whose adverts often offer visa help. Their openings are read first. */
export const VISA_BOARDS = new Set(
  'anthropic monzo n26 trivago agoda graphcore gsrmarkets affirm verkada jumptrading oneacrefund traderepublicbank mongodb Evolution n8n wayve dust photoroom marshmallow'.split(' ')
);

/** On the Dutch immigration service's register of recognised sponsors for work (ind.nl), checked by name on 31 December 2026. */
export const DUTCH_SPONSORS = new Set(
  'adyen catawiki mollie Boskalis Coolblue SopraSteria1 AECOM2 TurnerTownsend Eurofins SGS BoschGroup HMGroup Alten flowtraders imc nebius jetbrains databricks elastic mongodb datadog stripe cloudflare gitlab flexport celonis dept Averydennison Colliers deliveroo jumptrading flix Securitas Veolia Experian okta zscaler twilio'.split(' ')
);

/** Other names and codes a location may use for a country. */
const ALIASES: Record<string, string> = {
  US: 'United States|USA|US|U\\.S\\.', GB: 'UK|GBR|England|Scotland|Wales', NL: 'Holland|NLD', CZ: 'Czech Republic', AE: 'UAE',
  KR: 'Korea', IN: 'IND', JP: 'JPN', DE: 'DEU', FR: 'FRA', AU: 'AUS', CA: 'CAN', TR: 'Turkey', BR: 'Brasil', IE: 'IRL', SG: 'SGP',
};

/** Cities that listings often name without their country. */
const CITIES: Record<string, string> = {
  US: 'San Francisco|New York|NYC|Seattle|Chicago|Boston|Austin|Denver|Los Angeles|Washington|San Mateo|Mountain View|Palo Alto|Bay Area|Atlanta|Dallas|Houston|Miami|Portland|Phoenix|Philadelphia|San Diego|Santa Clara|Bellevue|Redwood City',
  GB: 'London|Manchester|Edinburgh|Bristol|Birmingham|Leeds|Glasgow|Cardiff|Belfast', AU: 'Sydney|Melbourne|Brisbane|Perth|Adelaide|Canberra',
  CA: 'Toronto|Vancouver|Montr[eé]al|Ottawa|Calgary|Ontario|Quebec|British Columbia|Alberta', IE: 'Dublin|Cork|Galway', DE: 'Berlin|Munich|M[uü]nchen|Hamburg|Frankfurt|Cologne|D[uü]sseldorf|Stuttgart',
  FR: 'Paris|Lyon', NL: 'Amsterdam|Rotterdam|Utrecht|Eindhoven|The Hague|Den Haag|Maastricht', EE: 'Tallinn', LT: 'Vilnius', LV: 'Riga', CY: 'Limassol|Nicosia', QA: 'Doha', ES: 'Madrid|Barcelona|Valencia', IT: 'Milan|Rome', PT: 'Lisbon|Porto', PL: 'Warsaw|Warszawa|Krak[oó]w|Wroc[lł]aw',
  HU: 'Budapest', CZ: 'Prague', RO: 'Bucharest', BG: 'Sofia', RS: 'Belgrade', GR: 'Athens', SE: 'Stockholm', DK: 'Copenhagen', NO: 'Oslo', FI: 'Helsinki', CH: 'Z[uü]rich|Geneva',
  AT: 'Vienna|Linz|Graz', BE: 'Brussels', IN: 'Bangalore|Bengaluru|Mumbai|Hyderabad|Gurugram|Gurgaon|Delhi|Pune|Chennai', JP: 'Tokyo|Osaka', KR: 'Seoul', TW: 'Taipei', TH: 'Bangkok',
  PH: 'Manila', MY: 'Kuala Lumpur', ID: 'Jakarta', VN: 'Hanoi|Ho Chi Minh', NZ: 'Auckland|Wellington', IL: 'Tel Aviv', AE: 'Dubai|Abu Dhabi', SA: 'Riyadh', TR: 'Istanbul',
  NG: 'Lagos|Abuja', KE: 'Nairobi', ZA: 'Cape Town|Johannesburg', GH: 'Accra', EG: 'Cairo', MA: 'Casablanca', RW: 'Kigali', MX: 'Mexico City|Guadalajara|Monterrey',
  BR: 'S[aã]o Paulo|Rio de Janeiro', AR: 'Buenos Aires', CO: 'Bogot[aá]|Medell[ií]n', CL: 'Santiago', PE: 'Lima', CR: 'San Jos[eé], Costa Rica',
};

const STATES =
  /\b(?:AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|California|Texas|Florida|Illinois|Massachusetts|Virginia|Colorado|New Jersey|Maryland|North Carolina|Arizona|Pennsylvania|Ohio)\b/;

const COUNTRY_CODES =
  'AE AR AT AU BE BG BR CA CH CL CO CR CY CZ DE DK EE EG ES FI FR GB GH GR HK HR HU ID IE IL IN IT JP KE KR LT LU LV MA MT MX MY NG NL NO NZ PE PH PK PL PT QA RO RS RW SA SE SG SI SK TH TN TR TW TZ UA UG US UY VN ZA ZM ZW'.split(' ');
const regionName = new Intl.DisplayNames('en', { type: 'region' });
const whole = (words: string) => new RegExp(`(?<![\\p{L}])(?<!New )(?:${words})(?![\\p{L}])`, 'u');
const byName = COUNTRY_CODES.map((c) => [c, whole([regionName.of(c), ALIASES[c]].filter(Boolean).join('|'))] as const);
const byCity = Object.entries(CITIES).map(([c, cities]) => [c, whole(cities)] as const);

/** The countries one place name points to. A named country beats a city, and a city beats a US state. */
function countriesIn(place: string): string[] {
  for (const table of [byName, byCity]) {
    const hits = table.filter(([, re]) => re.test(place)).map(([c]) => c);
    if (hits.length) return hits;
  }
  return STATES.test(place) ? ['US'] : [];
}

/** Whether a location written by an employer includes a country. Vague ones such as "Remote" don't count. */
export function locationCovers(location: string, country: string): boolean {
  if (/worldwide|anywhere|global/i.test(location)) return true;
  return location.split(/[;|/•]| or /i).some((place) => countriesIn(place).includes(country));
}
