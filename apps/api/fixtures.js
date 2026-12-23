const countryNames = new Set([
  'afghanistan', 'australia', 'bangladesh', 'england', 'india', 'ireland', 'namibia',
  'nepal', 'netherlands', 'new zealand', 'pakistan', 'scotland', 'south africa',
  'sri lanka', 'united arab emirates', 'west indies', 'zimbabwe', 'usa', 'united states',
]);

const leagueWords = /\b(ipl|indian premier league|big bash|bbl|psl|cpl|sa20|the hundred|major league cricket|mlc|super smash|t20 league)\b/i;
const womenWords = /\b(women|women's|womens|female)\b/i;

export function fixtureCategory(seriesName = '', name = '', format = '', teams = []) {
  const searchable = `${seriesName} ${name} ${teams.join(' ')}`;
  if (womenWords.test(searchable)) return 'women';
  if (String(format).toLowerCase() === 't20' && leagueWords.test(searchable)) return 't20-leagues';
  if (leagueWords.test(searchable)) return 't20-leagues';
  if (/\b(test|odi|t20i|international|world cup|champions trophy|asia cup|tour of|series)\b/i.test(`${seriesName} ${name}`)
    || teams.filter((team) => countryNames.has(team.toLowerCase())).length >= 2) return 'international';
  return 'domestic';
}

export function normalizeFixture(item) {
  if (!item || typeof item.id !== 'string' || !item.id.trim()) return null;
  const rawTeams = Array.isArray(item.teams) ? item.teams : [];
  const teams = rawTeams.map((team) => typeof team === 'string' ? team.trim() : String(team?.name || '').trim()).filter(Boolean).slice(0, 2);
  if (teams.length < 2 && typeof item.name === 'string') {
    const parts = item.name.split(/\s+v(?:s)?\.?\s+/i);
    if (parts.length >= 2) teams.splice(0, teams.length, parts[0].trim(), parts[1].split(',')[0].trim());
  }
  if (teams.length < 2) return null;
  const startRaw = item.dateTimeGMT || item.dateTime || item.startTime;
  const startIso = typeof startRaw === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(startRaw) ? `${startRaw}Z` : startRaw;
  const startAt = startIso && Number.isFinite(Date.parse(startIso)) ? new Date(startIso) : null;
  const dateRaw = typeof item.date === 'string' ? item.date.slice(0, 10) : null;
  const scheduledDate = startAt ? startAt.toISOString().slice(0, 10) : /^\d{4}-\d{2}-\d{2}$/.test(dateRaw || '') ? dateRaw : null;
  const seriesName = String(item.seriesName || item.series || item.tournament || item.competition || '').trim();
  const format = String(item.matchType || item.format || '').trim().toLowerCase();
  return {
    externalId: item.id,
    name: String(item.name || `${teams[0]} vs ${teams[1]}`).trim(),
    seriesName,
    teams,
    format,
    venue: String(item.venue || '').trim(),
    startAt,
    scheduledDate,
    providerStatus: String(item.status || '').trim(),
    category: fixtureCategory(seriesName, String(item.name || ''), format, teams),
    score: Array.isArray(item.score) ? item.score : [],
    source: 'sample',
  };
}

export function fixtureStatus(fixture, now = Date.now()) {
  const status = String(fixture.providerStatus || '').toLowerCase();
  if (/\b(won|draw|no result|abandoned|cancelled|completed|finished|result)\b/.test(status)) return 'COMPLETED';
  if (/\b(live|innings|stumps|in progress|break)\b/.test(status)) return 'LIVE';
  if (fixture.startAt && new Date(fixture.startAt).getTime() <= now) return 'LIVE';
  return 'UPCOMING';
}

export function fixtureCountdown(fixture, now = Date.now()) {
  if (!fixture.startAt || fixtureStatus(fixture, now) !== 'UPCOMING') return null;
  return Math.max(0, new Date(fixture.startAt).getTime() - now);
}

export function sampleFixtures(now = Date.now()) {
  const day = 24 * 60 * 60 * 1000;
  const fixtures = [
    { id:'sample-men-01', name:'India vs Australia', seriesName:'Krikbuzz Sample International Cup', teams:['India','Australia'], matchType:'t20i', venue:'Sample Cricket Ground, Mumbai', startAt:new Date(now+3*60*60*1000), status:'Match not started' },
    { id:'sample-men-02', name:'Mumbai Indians vs Chennai Super Kings', seriesName:'Krikbuzz Sample Indian Premier League', teams:['Mumbai Indians','Chennai Super Kings'], matchType:'t20', venue:'Krikbuzz Sample Arena', startAt:new Date(now+8*60*60*1000), status:'Match not started' },
    { id:'sample-men-03', name:'England vs South Africa', seriesName:'Krikbuzz Sample International Series', teams:['England','South Africa'], matchType:'odi', venue:'Sample Riverside Ground', startAt:new Date(now+day+4*60*60*1000), status:'Match not started' },
    { id:'sample-men-04', name:'North Coast XI vs Highland XI', seriesName:'Krikbuzz Sample Domestic Cup', teams:['North Coast XI','Highland XI'], matchType:'odi', venue:'North Coast Sample Oval', startAt:new Date(now+day+8*60*60*1000), status:'Match not started' },
    { id:'sample-men-05', name:'Pakistan vs Bangladesh', seriesName:'Krikbuzz Sample International Cup', teams:['Pakistan','Bangladesh'], matchType:'t20i', venue:'Krikbuzz Sample Oval', startAt:new Date(now-20*60*1000), status:'Live match in progress' },
    { id:'sample-men-06', name:'New Zealand vs Sri Lanka', seriesName:'Krikbuzz Sample International Cup', teams:['New Zealand','Sri Lanka'], matchType:'test', venue:'Krikbuzz Sample Ground', startAt:new Date(now-day), status:'Match completed' },
    { id:'sample-men-07', name:'River City XI vs Desert Hawks', seriesName:'Krikbuzz Sample Domestic Cup', teams:['River City XI','Desert Hawks'], matchType:'t20', venue:'River City Sample Park', startAt:new Date(now+3*day+6*60*60*1000), status:'Match not started' },
    { id:'sample-men-08', name:'Brisbane Heat vs Sydney Sixers', seriesName:'Krikbuzz Sample Big Bash League', teams:['Brisbane Heat','Sydney Sixers'], matchType:'t20', venue:'Krikbuzz Sample Brisbane Ground', startAt:new Date(now+2*day+4*60*60*1000), status:'Match not started' },
    { id:'sample-women-01', name:'India Women vs Australia Women', seriesName:'Krikbuzz Sample Women’s T20 Series', teams:['India Women','Australia Women'], matchType:'t20i', venue:'Krikbuzz Sample Ground, Pune', startAt:new Date(now+5*60*60*1000), status:'Match not started' },
    { id:'sample-women-02', name:'Sydney Sixers Women vs Melbourne Stars Women', seriesName:'Krikbuzz Sample Women’s Big Bash League', teams:['Sydney Sixers Women','Melbourne Stars Women'], matchType:'t20', venue:'Sample Harbour Oval', startAt:new Date(now+day+3*60*60*1000), status:'Match not started' },
    { id:'sample-women-03', name:'England Women vs South Africa Women', seriesName:'Krikbuzz Sample Women’s International Series', teams:['England Women','South Africa Women'], matchType:'odi', venue:'Sample County Ground', startAt:new Date(now+day+7*60*60*1000), status:'Match not started' },
    { id:'sample-women-04', name:'Pakistan Women vs Bangladesh Women', seriesName:'Krikbuzz Sample Women’s T20 Series', teams:['Pakistan Women','Bangladesh Women'], matchType:'t20i', venue:'Krikbuzz Sample Oval', startAt:new Date(now+2*day+4*60*60*1000), status:'Match not started' },
    { id:'sample-women-05', name:'Coastal Queens vs Highland Falcons', seriesName:'Krikbuzz Sample Women’s Domestic Cup', teams:['Coastal Queens','Highland Falcons'], matchType:'odi', venue:'Sample Coast Ground', startAt:new Date(now+2*day+8*60*60*1000), status:'Match not started' },
    { id:'sample-women-06', name:'West Indies Women vs New Zealand Women', seriesName:'Krikbuzz Sample Women’s International Series', teams:['West Indies Women','New Zealand Women'], matchType:'t20i', venue:'Krikbuzz Sample Cricket Park', startAt:new Date(now+3*day+5*60*60*1000), status:'Match not started' },
    { id:'sample-women-07', name:'Capital Royals Women vs Valley Strikers Women', seriesName:'Krikbuzz Sample Women’s T20 League', teams:['Capital Royals Women','Valley Strikers Women'], matchType:'t20', venue:'Sample Capital Stadium', startAt:new Date(now+4*day+6*60*60*1000), status:'Match not started' },
  ];
  return fixtures.map((fixture) => normalizeFixture({
    ...fixture,
    dateTimeGMT: fixture.startAt.toISOString(),
  })).filter(Boolean).map((fixture) => ({ ...fixture, source:'sample' }));
}

