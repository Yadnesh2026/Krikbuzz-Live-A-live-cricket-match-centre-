const balancedField = ['slip', 'point', 'cover', 'mid-off', 'mid-on', 'square-leg', 'fine-leg', 'deep-cover', 'long-on'];
const svgNamespace = 'http://www.w3.org/2000/svg';

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function svgElement(tag, attributes = {}) {
  const node = document.createElementNS(svgNamespace, tag);
  Object.entries(attributes).forEach(([name, value]) => node.setAttribute(name, String(value)));
  return node;
}

function formatNumber(value, digits = 2) {
  const number = Number(value);
  return Number.isFinite(number) ? number.toFixed(digits) : '—';
}

export function createTacticalRoom(root, request) {
  root.innerHTML = `
    <div class="tactical-room">
      <section class="card tactical-context-card" aria-label="Live match intelligence">
        <div class="tactical-context-heading">
          <div>
            <span class="tactical-live-indicator"><i></i> LIVE MATCH INTELLIGENCE</span>
            <h2 id="tactical-team-line">Loading live match…</h2>
          </div>
          <span id="tactical-context-status" class="tactical-context-status" role="status" aria-live="polite">Connecting to match data…</span>
        </div>
        <div id="tactical-live-stats" class="tactical-live-stats"></div>
        <div class="tactical-player-grid">
          <section class="tactical-player-panel">
            <div class="tactical-panel-kicker">AT THE CREASE</div>
            <div id="tactical-batters" class="tactical-batters"></div>
          </section>
          <section class="tactical-player-panel tactical-bowler-panel">
            <div class="tactical-panel-kicker">CURRENT BOWLER</div>
            <div id="tactical-bowler" class="tactical-bowler">Waiting for bowling figures…</div>
          </section>
        </div>
      </section>

      <section class="card tactical-deliveries-card">
        <div class="section-title">
          <div><span class="bar"></span><h3>Recent deliveries</h3></div>
          <span id="tactical-delivery-count" class="muted">LAST 18</span>
        </div>
        <div id="tactical-deliveries" class="tactical-deliveries" aria-label="Most recent recorded deliveries">
          <p class="tactical-empty">Loading delivery history…</p>
        </div>
      </section>

      <div class="tactical-board-grid">
        <section class="card tactical-ground-card">
          <div class="section-title tactical-section-title">
            <div><span class="bar"></span><h3>Interactive field</h3></div>
          </div>
          <div class="tactical-view-toggle" role="group" aria-label="Tactical view">
            <button type="button" data-tactical-view="fielding" aria-pressed="true">Fielding view</button>
            <button type="button" data-tactical-view="batting" aria-pressed="false">Batting view</button>
          </div>
          <p class="tactical-view-hint" id="tactical-view-hint">Choose a field preset or tap a fielder to highlight it.</p>
          <div id="tactical-ground" class="tactical-ground"></div>
          <div class="mi-ground-controls">
            <section class="mi-card mi-presets-card" aria-label="Smart field placement presets">
              <div class="mi-card-heading"><span>SMART FIELD PLACEMENT</span><span id="mi-recommended-preset" class="mi-source">SUGGESTED FIELD</span></div>
              <div id="tactical-field-presets" class="mi-field-presets" role="group" aria-label="Field placement preset"></div>
              <p class="mi-card-note">Presets update the illustrative field above; they are not verified live field positions. Use them to compare attacking and defensive shapes, then confirm actual placements with the captain and bowler.</p>
            </section>

            <section class="mi-card mi-scenario-card" aria-label="What-if scenario simulator">
              <div class="mi-card-heading"><span>WHAT-IF SCENARIO</span><span class="mi-source">SIMULATION ONLY</span></div>
              <p class="mi-card-note">Explore a hypothetical next-over total. The live match is never changed.</p>
              <form id="mi-scenario-form" class="mi-scenario-form">
                <label>Runs<input id="mi-scenario-runs" type="number" min="0" max="36" value="6" inputmode="numeric"></label>
                <label>Wickets<select id="mi-scenario-wickets"><option value="0">0</option><option value="1">1</option><option value="2">2</option><option value="3">3</option></select></label>
                <button type="submit">Simulate</button>
              </form>
              <p id="mi-scenario-status" class="mi-card-note" role="status" aria-live="polite"></p>
              <div id="mi-scenario-result" class="mi-scenario-result">
                <p class="mi-scenario-placeholder">Projected score, run rate and pressure will appear here.</p>
              </div>
            </section>
          </div>
        </section>

        <section class="card tactical-analysis-card tactical-intelligence-card" aria-label="Match Intelligence Centre">
          <div class="tactical-analysis-heading">
            <div>
              <h3>Match Intelligence Centre</h3>
            </div>
            <span id="tactical-intelligence-source" class="mi-source">WAITING FOR DATA</span>
          </div>

          <div class="mi-grid">
            <section class="mi-card mi-pressure-card" aria-label="Live match pressure index">
              <div class="mi-card-heading"><span>LIVE PRESSURE INDEX</span><span id="mi-pressure-band" class="mi-badge">—</span></div>
              <div class="mi-pressure-layout">
                <div id="mi-pressure-ring" class="mi-pressure-ring" role="img" aria-label="Calculated match pressure">
                  <div><strong id="mi-pressure-value">—</strong><small>/100</small></div>
                </div>
                <div class="mi-pressure-detail">
                  <p id="mi-pressure-note">Waiting for live score data.</p>
                  <div id="mi-pressure-factors" class="mi-pressure-factors"></div>
                </div>
              </div>
            </section>

            <section class="mi-card mi-momentum-card" aria-label="Live match momentum">
              <div class="mi-card-heading"><span>LIVE MOMENTUM</span><span id="mi-momentum-trend" class="mi-badge">FORMING</span></div>
              <div id="mi-momentum-chart" class="mi-momentum-chart" role="img" aria-label="Recent over run totals"></div>
              <p id="mi-momentum-summary" class="mi-card-note">Waiting for recorded overs.</p>
            </section>

            <section class="mi-card mi-matchup-card" aria-label="Current batter versus bowler statistics">
              <div class="mi-card-heading"><span>BATTER VS BOWLER</span><span class="mi-source">STORED BALLS</span></div>
              <div id="mi-matchup"></div>
            </section>

            <section class="mi-card mi-recommendations-card" aria-label="Deterministic tactical recommendations">
              <div class="mi-card-heading"><span>TACTICAL RECOMMENDATIONS</span><span class="mi-source">RULE-BASED</span></div>
              <div id="mi-recommendations" class="mi-recommendations">
                <p class="tactical-empty">Waiting for enough match data.</p>
              </div>
            </section>

          </div>

        </section>
      </div>
    </div>`;

  const fieldViewButtons = [...root.querySelectorAll('[data-tactical-view]')];
  let context = null;
  let currentView = 'fielding';
  let selectedPreset = 'balanced';
  let selectedPosition = '';
  let selectedArea = '';
  let scenarioResult = null;
  let scenarioBusy = false;
  let active = false;
  let refreshing = false;
  let groundInitialized = false;
  let refreshTimer = null;

  function renderLiveStats() {
    if (!context) return;
    const match = context.match;
    root.querySelector('#tactical-team-line').textContent = `${match.battingTeam} batting · ${match.bowlingTeam} bowling`;
    const phaseLabel = `${match.phase} · ${match.wicketsRemaining} wickets in hand`;
    const stats = [
      ['SCORE', `${match.runs}/${match.wickets}`, `${match.battingTeam} · innings ${match.inningsInMatch}`],
      ['OVERS', match.overs, `${formatNumber(match.oversRemaining, 1)} overs remaining`],
      ['CURRENT RATE', formatNumber(match.runRate), 'runs per over'],
      ['REQUIRED RATE', match.requiredRunRate === null ? '—' : formatNumber(match.requiredRunRate), match.runsRequired === null ? 'First innings' : `${match.runsRequired} runs · ${match.ballsRemaining} balls`],
      ['PARTNERSHIP', `${match.partnership.runs} (${match.partnership.legalBalls})`, 'runs · legal balls'],
      ['MATCH PHASE', match.phase.toUpperCase(), phaseLabel],
    ];
    const statHost = root.querySelector('#tactical-live-stats');
    statHost.replaceChildren(...stats.map(([labelText, valueText, detailText]) => {
      const card = element('div', 'tactical-stat');
      card.append(element('span', 'tactical-panel-kicker', labelText), element('strong', '', valueText), element('small', '', detailText));
      return card;
    }));

    const batters = root.querySelector('#tactical-batters');
    if (!match.batters.length) {
      batters.replaceChildren(element('p', 'tactical-empty', 'No active batters are recorded.'));
    } else {
      batters.replaceChildren(...match.batters.map((batter) => {
        const row = element('div', 'tactical-batter-row');
        const identity = element('div', 'tactical-batter-identity');
        identity.append(element('b', '', batter.name));
        if (batter.onStrike) identity.append(element('span', 'tactical-striker-tag', 'ON STRIKE'));
        const score = element('strong');
        score.append(document.createTextNode(`${batter.runs} `), element('small', '', `(${batter.ballsFaced})`));
        row.append(identity, score);
        row.append(element('span', 'tactical-player-detail', `${batter.fours} fours · ${batter.sixes} sixes · SR ${formatNumber(batter.strikeRate, 1)}`));
        return row;
      }));
    }

    const bowler = match.currentBowler;
    const bowlerHost = root.querySelector('#tactical-bowler');
    if (!bowler) {
      bowlerHost.textContent = 'Bowling figures are not available yet.';
    } else {
      bowlerHost.replaceChildren(
        element('b', '', bowler.name),
        element('span', 'tactical-bowler-figures', `${bowler.overs} overs · ${bowler.wickets}/${bowler.runsConceded} · ECO ${formatNumber(bowler.economy)}`),
      );
    }

    root.querySelector('#tactical-context-status').textContent = `LIVE DATA · UPDATED ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
    renderRecentDeliveries();
    renderIntelligence();
    renderFieldPresets();
    if (!groundInitialized) {
      renderGround();
      groundInitialized = true;
    }
  }

  function renderIntelligence() {
    const pressure = context?.pressureIndex;
    const ring = root.querySelector('#mi-pressure-ring');
    const score = Number(pressure?.value);
    if (Number.isFinite(score)) {
      ring.style.setProperty('--mi-pressure', `${Math.max(0, Math.min(100, score))}%`);
      ring.dataset.pressure = pressure.band || 'low';
      ring.setAttribute('aria-label', `Calculated match pressure ${score} out of 100, ${pressure.band || 'low'}`);
      root.querySelector('#mi-pressure-value').textContent = String(score);
      root.querySelector('#mi-pressure-band').textContent = `${String(pressure.band || 'low').toUpperCase()} PRESSURE`;
      root.querySelector('#mi-pressure-note').textContent = pressure.basis;
      const factorHost = root.querySelector('#mi-pressure-factors');
      factorHost.replaceChildren(...(pressure.factors || []).map((factor) => {
        const row = element('div', 'mi-pressure-factor');
        const heading = element('div', 'mi-factor-heading');
        heading.append(element('span', '', factor.label), element('b', '', `${formatNumber(factor.value, 1)}/${factor.maximum}`));
        const track = element('div', 'mi-factor-track');
        const bar = element('span', '');
        const width = factor.maximum ? Math.max(0, Math.min(100, factor.value / factor.maximum * 100)) : 0;
        bar.style.width = `${width}%`;
        track.append(bar);
        row.append(heading, track);
        return row;
      }));
    }

    const momentum = context?.momentum;
    const chart = root.querySelector('#mi-momentum-chart');
    root.querySelector('#mi-momentum-trend').textContent = String(momentum?.trend || 'forming').toUpperCase();
    root.querySelector('#mi-momentum-summary').textContent = momentum?.summary || 'Waiting for recorded overs.';
    const overs = momentum?.overs || [];
    const maxRuns = Math.max(1, ...overs.map((over) => Number(over.runs) || 0));
    chart.replaceChildren(...overs.map((over) => {
      const column = element('div', 'mi-momentum-column');
      column.title = `Over ${over.over}: ${over.runs} runs, ${over.wickets} wickets`;
      const track = element('div', 'mi-momentum-track');
      const bar = element('span', 'mi-momentum-bar');
      bar.style.height = `${Math.max(5, Number(over.runs) / maxRuns * 100)}%`;
      if (over.wickets) bar.classList.add('has-wicket');
      track.append(bar);
      column.append(track, element('small', '', `O${over.over}`), element('b', '', String(over.runs)));
      if (over.wickets) column.append(element('i', '', `${over.wickets}W`));
      return column;
    }));
    chart.setAttribute('aria-label', overs.length
      ? `Runs by recent over: ${overs.map((over) => `over ${over.over}, ${over.runs} runs, ${over.wickets} wickets`).join('; ')}`
      : 'No recorded overs yet');

    const matchupHost = root.querySelector('#mi-matchup');
    const matchups = context?.matchup || [];
    if (!matchups.length) {
      matchupHost.replaceChildren(element('p', 'mi-card-note', 'A current batter and bowler are needed to show this matchup.'));
    } else {
      const table = document.createElement('table');
      table.className = 'mi-matchup-table';
      const head = document.createElement('thead');
      const headRow = document.createElement('tr');
      ['Batter', 'Balls', 'Runs', 'SR', 'Out'].forEach((label) => headRow.append(element('th', '', label)));
      head.append(headRow);
      const body = document.createElement('tbody');
      matchups.forEach((item) => {
        const row = document.createElement('tr');
        row.append(element('th', '', item.batterName));
        row.append(element('td', '', item.hasSample ? String(item.balls) : '—'));
        row.append(element('td', '', item.hasSample ? String(item.batterRuns) : '—'));
        row.append(element('td', '', item.strikeRate === null ? '—' : formatNumber(item.strikeRate, 1)));
        row.append(element('td', '', item.hasSample ? String(item.dismissals) : '—'));
        body.append(row);
      });
      table.append(head, body);
      matchupHost.replaceChildren(table, element('p', 'mi-card-note', `Current bowler: ${matchups[0].bowlerName}. Stats use stored deliveries only.`));
    }

    const recommendationHost = root.querySelector('#mi-recommendations');
    const recommendations = context?.recommendations || [];
    if (!recommendations.length) {
      recommendationHost.replaceChildren(element('p', 'tactical-empty', 'No rule-based recommendation is available for this match state yet.'));
    } else {
      recommendationHost.replaceChildren(...recommendations.map((recommendation) => {
        const card = element('article', 'mi-recommendation');
        card.append(element('b', '', recommendation.title), element('p', '', recommendation.detail));
        if (recommendation.presetId) {
          const apply = element('button', 'mi-apply-preset', `Use ${recommendation.presetId} field`);
          apply.type = 'button';
          apply.addEventListener('click', () => selectPreset(recommendation.presetId));
          card.append(apply);
        }
        return card;
      }));
    }
    const suggestedPreset = context?.fieldPresets?.find((preset) => preset.id === context.recommendedPreset);
    root.querySelector('#mi-recommended-preset').textContent = suggestedPreset
      ? `DATA SUGGESTS ${suggestedPreset.label.toUpperCase()}`
      : 'USER SELECTABLE';
    root.querySelector('#tactical-intelligence-source').textContent = `${String(context?.deliverySource || 'live').toUpperCase()} · LIVE`;
    renderScenario();
  }

  function selectPreset(presetId) {
    if (!context?.fieldPresets?.some((preset) => preset.id === presetId)) return;
    selectedPreset = presetId;
    selectedPosition = '';
    selectedArea = '';
    renderFieldPresets();
    renderGround();
  }

  function renderFieldPresets() {
    const host = root.querySelector('#tactical-field-presets');
    if (!host) return;
    const presets = context?.fieldPresets || [];
    host.replaceChildren(...presets.map((preset) => {
      const button = element('button', `mi-field-preset${selectedPreset === preset.id ? ' is-active' : ''}`);
      button.type = 'button';
      button.setAttribute('aria-pressed', String(selectedPreset === preset.id));
      button.append(element('b', '', preset.label), element('small', '', preset.description));
      button.addEventListener('click', () => selectPreset(preset.id));
      return button;
    }));
  }

  function renderScenario() {
    const output = root.querySelector('#mi-scenario-result');
    const status = root.querySelector('#mi-scenario-status');
    const button = root.querySelector('#mi-scenario-form button');
    if (button) button.disabled = scenarioBusy || context?.match?.inningsStatus !== 'live';
    if (!scenarioResult) {
      output.hidden = false;
      output.replaceChildren(element('p', 'mi-scenario-placeholder', 'Projected score, run rate and pressure will appear here.'));
      return;
    }
    const isStale = context?.match?.seq !== scenarioResult.baseSeq;
    status.textContent = isStale
      ? 'Live deliveries changed since this scenario; run it again for the latest score.'
      : scenarioResult.assumption;
    status.classList.toggle('is-stale', isStale);
    output.hidden = false;
    output.replaceChildren(
      element('div', 'mi-scenario-stat', `PROJECTED SCORE ${scenarioResult.score}`),
      element('div', 'mi-scenario-stat', `OVERS ${scenarioResult.overs}`),
      element('div', 'mi-scenario-stat', `RUN RATE ${formatNumber(scenarioResult.runRate, 1)}`),
      element('div', 'mi-scenario-stat', `PRESSURE ${scenarioResult.pressureIndex.value}/100 · ${scenarioResult.pressureIndex.band.toUpperCase()}`),
    );
  }

  function deliveryResult(delivery) {
    if (delivery.wicket) return 'W';
    const labels = { wide: 'WD', 'no-ball': 'NB', bye: 'B', 'leg-bye': 'LB' };
    return labels[delivery.extra] || String(delivery.runs);
  }

  function renderRecentDeliveries() {
    const host = root.querySelector('#tactical-deliveries');
    const deliveries = context?.recentDeliveries || [];
    root.querySelector('#tactical-delivery-count').textContent = `${deliveries.length} OF LAST 18`;
    if (!deliveries.length) {
      host.replaceChildren(element('p', 'tactical-empty', 'No deliveries have been recorded in this innings yet.'));
      return;
    }
    const overs = [];
    deliveries.forEach((delivery) => {
      const overLabel = String(delivery.over).split('.')[0];
      let over = overs[overs.length - 1];
      if (!over || over.label !== overLabel) {
        over = { label: overLabel, deliveries: [], runs: 0, wickets: 0 };
        overs.push(over);
      }
      over.deliveries.push(delivery);
      over.runs += Number(delivery.runs) || 0;
      if (delivery.wicket) over.wickets += 1;
    });

    host.replaceChildren(...overs.map((over) => {
      const group = element('section', 'tactical-over-group');
      const runCount = `${over.runs} run${over.runs === 1 ? '' : 's'}`;
      const wicketCount = `${over.wickets} wicket${over.wickets === 1 ? '' : 's'}`;
      group.setAttribute('aria-label', `Over ${over.label}: ${runCount}, ${wicketCount}`);
      const heading = element('div', 'tactical-over-heading');
      const wicketSummary = over.wickets ? ` · ${over.wickets} WICKET${over.wickets === 1 ? '' : 'S'}` : '';
      const runSummary = `${over.runs} RUN${over.runs === 1 ? '' : 'S'}`;
      const deliverySummary = `${over.deliveries.length} DELIVER${over.deliveries.length === 1 ? 'Y' : 'IES'}`;
      heading.append(
        element('b', '', `OVER ${over.label}`),
        element('span', '', `${runSummary}${wicketSummary} · ${deliverySummary}`),
      );
      const balls = element('div', 'tactical-over-balls');
      over.deliveries.forEach((delivery) => {
        const result = deliveryResult(delivery);
        const card = element('article', `tactical-delivery${delivery.wicket ? ' is-wicket' : ''}${delivery.runs === 4 || delivery.runs === 6 ? ' is-boundary' : ''}`);
        const title = `${delivery.bowler} to ${delivery.batter}${delivery.commentary ? ` · ${delivery.commentary}` : ''}`;
        card.title = title;
        const outcome = delivery.wicket ? 'wicket' : `${delivery.runs} run${delivery.runs === 1 ? '' : 's'}`;
        card.setAttribute('aria-label', `${title}; ${result}; ${outcome}`);
        const extraMarker = delivery.extra === 'wide' || delivery.extra === 'no-ball' ? '+' : '';
        card.append(element('small', '', `${delivery.over}${extraMarker}`), element('b', '', result));
        balls.append(card);
      });
      group.append(heading, balls);
      return group;
    }));
  }

  function addGroundLabel(svg, x, y, text, className = '') {
    const label = svgElement('text', { x, y, class: `tactical-ground-label ${className}`.trim() });
    label.textContent = text;
    svg.append(label);
  }

  function selectPosition(positionId) {
    selectedPosition = selectedPosition === positionId ? '' : positionId;
    selectedArea = '';
    renderGround();
  }

  function selectArea(areaId) {
    selectedArea = selectedArea === areaId ? '' : areaId;
    selectedPosition = '';
    renderGround();
  }

  function addFielder(svg, position) {
    const selected = selectedPosition === position.id;
    const group = svgElement('g', {
      class: `tactical-ground-marker${selected ? ' is-selected' : ''}${currentView === 'batting' ? ' is-muted' : ''}`,
      role: 'button',
      tabindex: '0',
      'aria-label': position.label,
      'aria-pressed': String(selected),
    });
    group.append(svgElement('circle', { cx: position.x, cy: position.y, r: 9 }));
    addGroundLabel(group, position.x + 12, position.y + 3, position.label.toUpperCase());
    const title = svgElement('title');
    title.textContent = position.label;
    group.append(title);
    const choose = () => selectPosition(position.id);
    group.addEventListener('click', choose);
    group.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        choose();
      }
    });
    svg.append(group);
  }

  function renderGround() {
    const host = root.querySelector('#tactical-ground');
    if (!host) return;
    const fieldPreset = context?.fieldPresets?.find((preset) => preset.id === selectedPreset);
    const activePositions = fieldPreset?.positions || balancedField;
    const positions = new Map((context?.fieldPositions || []).map((position) => [position.id, position]));
    const svg = svgElement('svg', {
      viewBox: '0 0 640 420',
      role: 'img',
      'aria-label': currentView === 'fielding' ? 'Top-down illustrative cricket field with suggested fielder positions' : 'Top-down cricket field showing batting scoring opportunities',
    });
    const title = svgElement('title');
    title.textContent = currentView === 'fielding' ? 'Fielding tactics' : 'Batting opportunities';
    svg.append(title);
    svg.append(
      svgElement('ellipse', { cx: 320, cy: 210, rx: 296, ry: 184, class: 'tactical-ground-boundary' }),
      svgElement('ellipse', { cx: 320, cy: 210, rx: 166, ry: 105, class: 'tactical-ground-circle' }),
      svgElement('ellipse', { cx: 320, cy: 210, rx: 121, ry: 75, class: 'tactical-ground-inner' }),
      svgElement('rect', { x: 293, y: 143, width: 54, height: 134, rx: 4, class: 'tactical-pitch' }),
      svgElement('line', { x1: 279, y1: 160, x2: 361, y2: 160, class: 'tactical-crease' }),
      svgElement('line', { x1: 279, y1: 260, x2: 361, y2: 260, class: 'tactical-crease' }),
      svgElement('line', { x1: 311, y1: 153, x2: 329, y2: 153, class: 'tactical-stumps' }),
      svgElement('line', { x1: 311, y1: 267, x2: 329, y2: 267, class: 'tactical-stumps' }),
    );
    addGroundLabel(svg, 320, 31, 'BOUNDARY', 'tactical-ground-caption-label');
    addGroundLabel(svg, 320, 396, 'BOUNDARY', 'tactical-ground-caption-label');
    addGroundLabel(svg, 320, 174, 'BOWLER', 'tactical-ground-static-label');
    addGroundLabel(svg, 320, 255, 'STRIKER', 'tactical-ground-static-label');
    addGroundLabel(svg, 320, 298, 'KEEPER', 'tactical-ground-static-label');

    if (currentView === 'batting') {
      (context?.scoringAreas || []).forEach((area) => {
        const active = selectedArea === area.id;
        svg.append(svgElement('path', {
          d: `M320 250 Q${(320 + area.x) / 2} ${(250 + area.y) / 2 - 22} ${area.x} ${area.y}`,
          class: 'tactical-shot-lane',
        }));
        const marker = svgElement('g', {
          class: `tactical-scoring-zone${active ? ' is-selected' : ''}`,
          role: 'button',
          tabindex: '0',
          'aria-label': `${area.label}; illustrative scoring zone, not player statistics`,
          'aria-pressed': String(active),
        });
        marker.append(svgElement('circle', { cx: area.x, cy: area.y, r: active ? 23 : 18 }));
        addGroundLabel(marker, area.x, area.y + 3, 'RUNS');
        marker.addEventListener('click', () => selectArea(area.id));
        marker.addEventListener('keydown', (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            selectArea(area.id);
          }
        });
        svg.append(marker);
        addGroundLabel(svg, area.x, area.y + 34, area.label.toUpperCase());
      });
    }

    activePositions.forEach((positionId) => {
      const position = positions.get(positionId);
      if (position) addFielder(svg, position);
    });
    const keeper = { id: 'wicket-keeper', label: 'Wicketkeeper', x: 320, y: 305 };
    const bowler = { id: 'bowler', label: 'Bowler', x: 320, y: 176 };
    [keeper, bowler].forEach((position) => {
      const marker = svgElement('g', { class: 'tactical-ground-marker is-fixed', 'aria-hidden': 'true' });
      marker.append(svgElement('circle', { cx: position.x, cy: position.y, r: 7 }));
      const markerTitle = svgElement('title');
      markerTitle.textContent = position.label;
      marker.append(markerTitle);
      svg.append(marker);
    });
    host.replaceChildren(svg);
    root.querySelector('#tactical-view-hint').textContent = currentView === 'fielding'
      ? `Illustrative ${fieldPreset?.label?.toLowerCase() || 'balanced'} field · tap a fielder to highlight it.`
      : 'Illustrative scoring zones.';
  }

  async function refreshContext() {
    if (refreshing) return;
    refreshing = true;
    try {
      const next = await request('/api/matches/demo/tactical-context');
      if (!next?.match || !Array.isArray(next.recentDeliveries) || !Array.isArray(next.fieldPositions)
        || !next.pressureIndex || !next.momentum || !Array.isArray(next.matchup)
        || !Array.isArray(next.recommendations) || !Array.isArray(next.fieldPresets)) {
        throw new Error('The server returned incomplete tactical match data.');
      }
      context = next;
      root.querySelector('#tactical-context-status').classList.remove('is-error');
      renderLiveStats();
    } catch (error) {
      const status = root.querySelector('#tactical-context-status');
      status.textContent = context ? `LIVE DATA STALE · ${error.message}` : `Live match data unavailable: ${error.message}`;
      status.classList.add('is-error');
    } finally {
      refreshing = false;
    }
  }

  root.querySelector('#mi-scenario-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (scenarioBusy || !context) return;
    scenarioBusy = true;
    const status = root.querySelector('#mi-scenario-status');
    status.classList.remove('is-error', 'is-stale');
    status.textContent = 'Calculating a hypothetical over from the latest match snapshot…';
    renderScenario();
    try {
      scenarioResult = await request('/api/matches/demo/tactical-scenario', {
        method: 'POST',
        body: JSON.stringify({
          runsAdded: Number(root.querySelector('#mi-scenario-runs').value),
          wicketsLost: Number(root.querySelector('#mi-scenario-wickets').value),
        }),
      });
      renderScenario();
    } catch (error) {
      scenarioResult = null;
      status.textContent = error.message;
      status.classList.add('is-error');
    } finally {
      scenarioBusy = false;
      renderScenario();
    }
  });
  fieldViewButtons.forEach((button) => {
    button.addEventListener('click', () => {
      currentView = button.dataset.tacticalView;
      selectedPosition = '';
      selectedArea = '';
      fieldViewButtons.forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
      renderGround();
    });
  });

  return {
    activate() {
      if (active) return;
      active = true;
      void refreshContext();
      refreshTimer = setInterval(() => {
        if (active && !document.hidden) void refreshContext();
      }, 5000);
    },
    deactivate() {
      active = false;
      if (refreshTimer) clearInterval(refreshTimer);
      refreshTimer = null;
    },
  };
}
