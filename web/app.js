(function () {
  const WEAPON_ORDER = ["phantom", "vandal", "melee", "operator"];
  const SETTINGS_KEY = "opd1.dashboard.settings";
  const SAVED_PLAYERS_KEY = "opd1.dashboard.savedPlayers";

  const DEFAULT_SETTINGS = {
    compactMode: false,
    showWeapons: true,
    showRecent: true,
    showRanks: true,
    highlightSelf: true,
    autoSaveSelf: false,
  };

  const SETTINGS_SCHEMA = [
    ["compactMode", "Compact cards", "Fit more match data on smaller screens."],
    ["showWeapons", "Show weapon skins", "Display Phantom, Vandal, Melee, and Operator tiles."],
    ["showRecent", "Show recent RR", "Display the last five competitive changes."],
    ["showRanks", "Show rank stack", "Display current, peak, and previous ranks."],
    ["highlightSelf", "Highlight my card", "Add a stronger outline around your player card."],
    ["autoSaveSelf", "Auto-save my profile", "Keep the latest snapshot of your own player card."],
  ];

  const state = {
    activeView: "live",
    heartbeat: null,
    socket: null,
    reconnectTimer: null,
    settings: loadSettings(),
    savedPlayers: loadSavedPlayers(),
  };

  const els = {
    connectionStatus: document.getElementById("connectionStatus"),
    stateStatus: document.getElementById("stateStatus"),
    modeValue: document.getElementById("modeValue"),
    mapValue: document.getElementById("mapValue"),
    playerCountValue: document.getElementById("playerCountValue"),
    updatedValue: document.getElementById("updatedValue"),
    playersView: document.getElementById("playersView"),
    emptyState: document.getElementById("emptyState"),
    myStatePanel: document.getElementById("myStatePanel"),
    savedPlayersView: document.getElementById("savedPlayersView"),
    savedEmptyState: document.getElementById("savedEmptyState"),
    settingsList: document.getElementById("settingsList"),
    resetSettingsButton: document.getElementById("resetSettingsButton"),
    clearSavedButton: document.getElementById("clearSavedButton"),
    sourceValue: document.getElementById("sourceValue"),
    sourceDescription: document.getElementById("sourceDescription"),
  };

  function loadJson(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (error) {
      console.warn("Could not load dashboard storage", error);
      return fallback;
    }
  }

  function saveJson(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      console.warn("Could not save dashboard storage", error);
    }
  }

  function loadSettings() {
    return Object.assign({}, DEFAULT_SETTINGS, loadJson(SETTINGS_KEY, {}));
  }

  function saveSettings() {
    saveJson(SETTINGS_KEY, state.settings);
  }

  function loadSavedPlayers() {
    const saved = loadJson(SAVED_PLAYERS_KEY, []);
    return Array.isArray(saved) ? saved : [];
  }

  function saveSavedPlayers() {
    saveJson(SAVED_PLAYERS_KEY, state.savedPlayers);
  }

  function text(value, fallback) {
    if (value === null || value === undefined || value === "") {
      return fallback || "-";
    }
    return String(value);
  }

  function escapeHtml(value) {
    return text(value, "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function imageHtml(src, alt, className) {
    if (!src) {
      return `<span class="fallback">${escapeHtml((alt || "?").slice(0, 2))}</span>`;
    }
    return `<img class="${className || ""}" src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="lazy">`;
  }

  function weaponArtHtml(src, alt) {
    if (!src) {
      return '<span class="weapon-fallback" aria-hidden="true"></span>';
    }
    return imageHtml(src, alt, "weapon-art");
  }

  function setConnection(label, className) {
    els.connectionStatus.textContent = label;
    els.connectionStatus.className = `status-pill ${className}`;
  }

  function formatTime(epochSeconds) {
    if (!epochSeconds) {
      return "-";
    }
    return new Date(epochSeconds * 1000).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  }

  function formatSavedTime(epochMs) {
    if (!epochMs) {
      return "-";
    }
    return new Date(epochMs).toLocaleString([], {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function mapName(heartbeat) {
    if (!heartbeat || !heartbeat.map) {
      return "-";
    }
    if (Array.isArray(heartbeat.map)) {
      return heartbeat.map[0] || "-";
    }
    if (typeof heartbeat.map === "object") {
      return heartbeat.map.name || "-";
    }
    return heartbeat.map;
  }

  function rrText(rr) {
    if (rr === null || rr === undefined || Number.isNaN(Number(rr))) {
      return "-";
    }
    const value = Number(rr);
    return value > 0 ? `+${value}` : String(value);
  }

  function percentText(value) {
    if (value === null || value === undefined || value === "") {
      return "-";
    }
    const raw = String(value);
    return raw.includes("%") || raw.includes("(") ? raw : `${raw}%`;
  }

  function kdText(value) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) {
      return "-";
    }
    return numeric.toFixed(2);
  }

  function getPlayers() {
    return state.heartbeat ? Object.values(state.heartbeat.players || {}) : [];
  }

  function playerId(player) {
    return text(player && player.puuid, text(player && player.name, "unknown"));
  }

  function isSelf(player) {
    return Boolean(state.heartbeat && player && playerId(player) === state.heartbeat.puuid);
  }

  function getSelfPlayer() {
    if (!state.heartbeat || !state.heartbeat.players) {
      return null;
    }
    return state.heartbeat.players[state.heartbeat.puuid] || null;
  }

  function teamKey(player) {
    const raw = text(player && (player.team || player.Team), "Other").toLowerCase();
    if (raw.includes("red")) {
      return "Red";
    }
    if (raw.includes("blue")) {
      return "Blue";
    }
    return "Party";
  }

  function getPartyPlayers() {
    const players = getPlayers();
    const self = getSelfPlayer();
    if (!self) {
      return [];
    }

    const selfPartyNumber = Number(self.partyNumber || 0);
    if (selfPartyNumber > 0) {
      return players.filter((player) => Number(player.partyNumber || 0) === selfPartyNumber);
    }

    if (teamKey(self) === "Party") {
      return players.filter((player) => teamKey(player) === "Party");
    }

    return [self];
  }

  function compactRankName(rank, fallback) {
    const raw = text(rank && rank.name, fallback || "Unranked");
    return raw
      .replace("ASCENDANT", "ASC")
      .replace("IMMORTAL", "IMM")
      .replace("DIAMOND", "DIA")
      .replace("PLATINUM", "PLAT")
      .replace("SILVER", "SIL")
      .replace("BRONZE", "BRZ")
      .replace("UNRANKED", "UNR");
  }

  function renderRankMini(label, rank, fallback, rr, variant) {
    const rankName = compactRankName(rank, fallback);
    const rankIcon = rank && (rank.icon || rank.smallIcon);
    const rrValue = rr !== undefined && rr !== null ? `<span>${escapeHtml(rrText(rr))}</span>` : "";
    return `
      <div class="rank-mini rank-${escapeHtml(variant || "default")}">
        <span class="rank-label">${escapeHtml(label)}</span>
        ${imageHtml(rankIcon, rankName, "rank-icon")}
        <strong>${escapeHtml(rankName)}</strong>
        ${rrValue}
      </div>
    `;
  }

  function renderRecent(matches) {
    if (!state.settings.showRecent) {
      return "";
    }

    const items = Array.isArray(matches) ? matches.slice(0, 5) : [];
    if (items.length === 0) {
      return '<span class="match-dot">-</span>';
    }
    return items
      .map((match) => {
        const result = match.result || "neutral";
        return `<span class="match-dot ${escapeHtml(result)}">${escapeHtml(rrText(match.rr))}</span>`;
      })
      .join("");
  }

  function renderWeapons(featuredWeapons) {
    if (!state.settings.showWeapons) {
      return "";
    }

    const weapons = featuredWeapons || {};
    return WEAPON_ORDER.map((key) => {
      const weapon = weapons[key] || {};
      const weaponName = text(weapon.weapon, key);
      const skinName = text(weapon.skinDisplayName, weaponName);
      const hasArt = Boolean(weapon.skinDisplayIcon);
      return `
        <article class="weapon-tile ${hasArt ? "has-art" : "is-empty"}">
          ${weaponArtHtml(weapon.skinDisplayIcon, skinName)}
          <span class="weapon-name">${escapeHtml(weaponName)}</span>
          <strong class="skin-name">${escapeHtml(skinName)}</strong>
        </article>
      `;
    }).join("");
  }

  function renderStats(player) {
    return `
      <div class="stat-row">
        <span><b>${escapeHtml(kdText(player.kd))}</b>KD</span>
        <span><b>${escapeHtml(percentText(player.headshotPercentage))}</b>HS</span>
        <span><b>${escapeHtml(percentText(player.winPercentage))}</b>WR</span>
        <span><b>${escapeHtml(text(player.level, "-"))}</b>LVL</span>
      </div>
    `;
  }

  function renderPlayer(player, options) {
    const config = options || {};
    const agent = player.agentAsset || {};
    const rank = player.rankAsset || {};
    const peakRank = player.peakRankAsset || {};
    const previousRank = player.previousRankAsset || {};
    const team = teamKey(player);
    const teamClass = team === "Red" ? "team-red" : "team-blue";
    const rankName = text(rank.name, player.rank || "Unranked");
    const rr = rank.rr !== undefined && rank.rr !== null ? rank.rr : player.rr;
    const agentIcon = agent.icon || player.agentImgLink || "";
    const selfClass = state.settings.highlightSelf && isSelf(player) ? "is-self" : "";
    const saveButton = config.saved
      ? `<button class="icon-button danger" type="button" data-remove-player="${escapeHtml(playerId(player))}" title="Remove saved player">x</button>`
      : `<button class="icon-button" type="button" data-save-player="${escapeHtml(playerId(player))}" title="Save player">+</button>`;
    const rankStrip = state.settings.showRanks
      ? `
        <div class="rank-strip">
          ${renderRankMini("Now", rank, rankName, rr, "now")}
          ${renderRankMini("Peak", peakRank, player.peakRank, null, "peak")}
          ${renderRankMini("Last", previousRank, player.previousRank, null, "last")}
        </div>
      `
      : "";
    const recentRow = state.settings.showRecent
      ? `<div class="recent-row">${renderRecent(player.recentMatches)}</div>`
      : "";
    const weaponsGrid = state.settings.showWeapons
      ? `<section class="weapons-grid">${renderWeapons(player.featuredWeapons)}</section>`
      : "";

    return `
      <article class="player-card ${teamClass} ${selfClass}">
        <section class="player-main">
          <div class="agent-frame">
            ${imageHtml(agentIcon, agent.name || player.agent || "Agent", "agent-icon")}
          </div>
          <div class="player-copy">
            <div class="player-heading">
              <strong class="player-name">${escapeHtml(player.name)}</strong>
              ${saveButton}
            </div>
            <span class="agent-name">${escapeHtml(text(agent.name || player.agent, "Unknown"))}</span>
            ${rankStrip}
            ${renderStats(player)}
            ${recentRow}
          </div>
        </section>
        ${weaponsGrid}
      </article>
    `;
  }

  function renderTeam(title, players, key) {
    if (players.length === 0) {
      return "";
    }
    const sideClass = key === "Red" ? "side-red" : key === "Blue" ? "side-blue" : "side-party";
    return `
      <section class="team-section ${sideClass}">
        <h2 class="team-title">
          <span>${escapeHtml(title)}</span>
          <b>${players.length}/5</b>
        </h2>
        <div class="player-stack">${players.map((player) => renderPlayer(player)).join("")}</div>
      </section>
    `;
  }

  function teamTitle(key, heartbeat) {
    if (key === "Party") {
      return "Party";
    }
    const self = heartbeat && heartbeat.players ? heartbeat.players[heartbeat.puuid] : null;
    const selfTeam = self ? teamKey(self) : null;
    if (selfTeam === key) {
      return "Your Team";
    }
    if ((key === "Blue" || key === "Red") && selfTeam && selfTeam !== "Party") {
      return "Enemy Team";
    }
    return key;
  }

  function renderLiveView() {
    const heartbeat = state.heartbeat;
    const players = getPlayers();

    if (players.length === 0) {
      els.playersView.innerHTML = "";
      els.emptyState.classList.add("visible");
      return;
    }

    const groups = { Blue: [], Red: [], Party: [] };
    players.forEach((player) => groups[teamKey(player)].push(player));
    const self = getSelfPlayer();
    const selfTeam = self ? teamKey(self) : null;
    const orderedKeys =
      selfTeam === "Blue"
        ? ["Blue", "Red", "Party"]
        : selfTeam === "Red"
          ? ["Red", "Blue", "Party"]
          : ["Party", "Blue", "Red"];
    const activeKeys = orderedKeys.filter((key) => groups[key].length > 0);
    els.playersView.classList.toggle("is-single", activeKeys.length <= 1);
    els.playersView.classList.toggle("is-versus", activeKeys.includes("Blue") && activeKeys.includes("Red"));

    const html = activeKeys
      .map((key) => renderTeam(teamTitle(key, heartbeat), groups[key], key))
      .join("");

    els.playersView.innerHTML = html;
    els.emptyState.classList.toggle("visible", html === "");
  }

  function renderMyStateView() {
    const self = getSelfPlayer();
    if (!self) {
      els.myStatePanel.innerHTML = `
        <div class="empty-state visible">
          <h2>My State is waiting</h2>
          <p>Your own player card appears here as soon as the app receives live data.</p>
        </div>
      `;
      return;
    }

    const partyPlayers = getPartyPlayers();
    const rank = self.rankAsset || {};
    const agent = self.agentAsset || {};
    els.myStatePanel.innerHTML = `
      <section class="self-panel">
        <div class="self-portrait">
          ${imageHtml(agent.portrait || agent.icon || self.agentImgLink, agent.name || self.agent || "Agent", "portrait-art")}
        </div>
        <div class="self-copy">
          <span class="label">Current player</span>
          <h2>${escapeHtml(self.name)}</h2>
          <p>${escapeHtml(text(agent.name || self.agent, "Unknown"))} on ${escapeHtml(mapName(state.heartbeat))}</p>
          <div class="stat-row large">
            <span><b>${escapeHtml(compactRankName(rank, self.rank))}</b>Rank</span>
            <span><b>${escapeHtml(rrText(self.rr))}</b>RR</span>
            <span><b>${escapeHtml(kdText(self.kd))}</b>KD</span>
            <span><b>${escapeHtml(percentText(self.headshotPercentage))}</b>HS</span>
          </div>
        </div>
      </section>
      <section class="party-panel">
        <div class="section-toolbar compact">
          <div>
            <span class="label">Party</span>
            <h2>${partyPlayers.length > 1 ? "With You" : "Solo"}</h2>
          </div>
          <strong>${partyPlayers.length}</strong>
        </div>
        <div class="party-grid">${partyPlayers.map((player) => renderPlayer(player)).join("")}</div>
      </section>
    `;
  }

  function renderSavedView() {
    if (state.savedPlayers.length === 0) {
      els.savedPlayersView.innerHTML = "";
      els.savedEmptyState.classList.add("visible");
      return;
    }

    els.savedEmptyState.classList.remove("visible");
    els.savedPlayersView.innerHTML = state.savedPlayers
      .map((player) => `
        <div class="saved-item">
          ${renderPlayer(player, { saved: true })}
          <span class="saved-time">Saved ${escapeHtml(formatSavedTime(player.savedAt))}</span>
        </div>
      `)
      .join("");
  }

  function renderSettings() {
    els.settingsList.innerHTML = SETTINGS_SCHEMA.map(([key, label, description]) => `
      <label class="setting-row">
        <span>
          <strong>${escapeHtml(label)}</strong>
          <small>${escapeHtml(description)}</small>
        </span>
        <input type="checkbox" data-setting="${escapeHtml(key)}" ${state.settings[key] ? "checked" : ""}>
      </label>
    `).join("");

    const config = window.OPD1_DASHBOARD_CONFIG || {};
    const wsPort = config.websocketPort || window.location.port || "-";
    els.sourceValue.textContent = `ws://${window.location.hostname || "127.0.0.1"}:${wsPort}`;
  }

  function renderSummary() {
    const heartbeat = state.heartbeat;
    const players = getPlayers();
    els.stateStatus.textContent = heartbeat ? text(heartbeat.state, "Live") : "Waiting";
    els.modeValue.textContent = heartbeat ? text(heartbeat.mode) : "-";
    els.mapValue.textContent = mapName(heartbeat);
    els.playerCountValue.textContent = String(players.length);
    els.updatedValue.textContent = heartbeat ? formatTime(heartbeat.time) : "-";
  }

  function renderActiveView() {
    document.querySelectorAll(".view").forEach((view) => {
      view.classList.toggle("is-active", view.id === `${state.activeView}View`);
    });
    document.querySelectorAll(".tab-button").forEach((button) => {
      button.classList.toggle("is-active", button.dataset.view === state.activeView);
    });
  }

  function applySettingsClasses() {
    document.body.classList.toggle("is-compact", state.settings.compactMode);
    document.body.classList.toggle("hide-weapons", !state.settings.showWeapons);
    document.body.classList.toggle("hide-recent", !state.settings.showRecent);
  }

  function render() {
    renderSummary();
    applySettingsClasses();
    renderLiveView();
    renderMyStateView();
    renderSavedView();
    renderSettings();
    renderActiveView();
  }

  function snapshotPlayer(player) {
    return {
      puuid: playerId(player),
      name: text(player.name, "Hidden Player"),
      team: text(player.team, "Party"),
      agent: text(player.agent, "Unknown"),
      agentAsset: player.agentAsset || {},
      rank: player.rank,
      rankAsset: player.rankAsset || {},
      peakRank: player.peakRank,
      peakRankAsset: player.peakRankAsset || {},
      previousRank: player.previousRank,
      previousRankAsset: player.previousRankAsset || {},
      rr: player.rr,
      kd: player.kd,
      headshotPercentage: player.headshotPercentage,
      winPercentage: player.winPercentage,
      level: player.level,
      recentMatches: Array.isArray(player.recentMatches) ? player.recentMatches.slice(0, 5) : [],
      featuredWeapons: player.featuredWeapons || {},
      savedAt: Date.now(),
    };
  }

  function savePlayerById(id) {
    const player = getPlayers().find((item) => playerId(item) === id);
    if (!player) {
      return;
    }
    const snapshot = snapshotPlayer(player);
    state.savedPlayers = [
      snapshot,
      ...state.savedPlayers.filter((item) => playerId(item) !== playerId(snapshot)),
    ].slice(0, 40);
    saveSavedPlayers();
    renderSavedView();
  }

  function removeSavedPlayer(id) {
    state.savedPlayers = state.savedPlayers.filter((player) => playerId(player) !== id);
    saveSavedPlayers();
    renderSavedView();
  }

  function maybeAutoSaveSelf() {
    if (!state.settings.autoSaveSelf) {
      return;
    }
    const self = getSelfPlayer();
    if (self) {
      savePlayerById(playerId(self));
    }
  }

  function setView(view) {
    state.activeView = view;
    renderActiveView();
  }

  function connect() {
    const config = window.OPD1_DASHBOARD_CONFIG || {};
    const port = config.websocketPort || window.location.port;
    const host = window.location.hostname || "127.0.0.1";
    const socket = new WebSocket(`ws://${host}:${port}`);
    state.socket = socket;
    setConnection("Connecting", "status-waiting");

    socket.addEventListener("open", () => setConnection("Live", "status-live"));
    socket.addEventListener("message", (event) => {
      try {
        const payload = JSON.parse(event.data);
        if (payload.type === "heartbeat") {
          state.heartbeat = payload;
          maybeAutoSaveSelf();
          render();
        }
      } catch (error) {
        console.warn("Invalid dashboard payload", error);
      }
    });
    socket.addEventListener("close", () => {
      setConnection("Offline", "status-offline");
      window.clearTimeout(state.reconnectTimer);
      state.reconnectTimer = window.setTimeout(connect, 1800);
    });
    socket.addEventListener("error", () => {
      setConnection("Offline", "status-offline");
      socket.close();
    });
  }

  function demoHeartbeat() {
    return {
      time: Math.floor(Date.now() / 1000),
      state: "INGAME",
      mode: "Competitive",
      map: "Ascent",
      puuid: "one",
      players: {
        one: {
          puuid: "one",
          name: "Sage Main",
          team: "Blue",
          partyNumber: 1,
          agent: "Sage",
          agentAsset: {
            name: "Sage",
            icon: "https://media.valorant-api.com/agents/569fdd95-4d10-43ab-ca70-79becc718b46/displayicon.png",
            portrait: "https://media.valorant-api.com/agents/569fdd95-4d10-43ab-ca70-79becc718b46/fullportrait.png",
          },
          rankAsset: {
            name: "ASCENDANT 2",
            icon: "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/22/largeicon.png",
            rr: 64,
          },
          peakRankAsset: {
            name: "IMMORTAL 1",
            icon: "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/24/largeicon.png",
          },
          previousRankAsset: {
            name: "DIAMOND 3",
            icon: "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/20/largeicon.png",
          },
          kd: 1.34,
          headshotPercentage: 28,
          winPercentage: "56 (122)",
          level: 248,
          recentMatches: [
            { result: "win", rr: 18 },
            { result: "loss", rr: -12 },
            { result: "win", rr: 21 },
            { result: "neutral", rr: 0 },
            { result: "win", rr: 15 },
          ],
          featuredWeapons: {
            phantom: {
              weapon: "Phantom",
              skinDisplayName: "Task Force 809 Phantom",
              skinDisplayIcon: "https://media.valorant-api.com/weaponskinchromas/b95ebb33-4051-077d-5482-aaa6cee20577/fullrender.png",
            },
            vandal: {
              weapon: "Vandal",
              skinDisplayName: "Immortalized Vandal",
              skinDisplayIcon: "https://media.valorant-api.com/weaponskinchromas/64c51524-43da-875e-ff0d-db97f3e6194e/fullrender.png",
            },
            melee: {
              weapon: "Melee",
              skinDisplayName: "Task Force 809 Knife",
              skinDisplayIcon: "https://media.valorant-api.com/weaponskinchromas/5d5b1d55-4047-a5c6-b1d2-23a940d55fb0/fullrender.png",
            },
            operator: {
              weapon: "Operator",
              skinDisplayName: "RGX 11z Pro Operator",
              skinDisplayIcon: "https://media.valorant-api.com/weaponskinchromas/5585cf27-4f9a-2957-3e55-32af1c77e578/fullrender.png",
            },
          },
        },
        three: {
          puuid: "three",
          name: "Party Reyna",
          team: "Blue",
          partyNumber: 1,
          agent: "Reyna",
          agentAsset: {
            name: "Reyna",
            icon: "https://media.valorant-api.com/agents/a3bfb853-43b2-7238-a4f1-ad90e9e46bcc/displayicon.png",
            portrait: "https://media.valorant-api.com/agents/a3bfb853-43b2-7238-a4f1-ad90e9e46bcc/fullportrait.png",
          },
          rankAsset: { name: "DIAMOND 3", rr: 12 },
          peakRankAsset: { name: "ASCENDANT 1" },
          previousRankAsset: { name: "DIAMOND 1" },
          kd: 1.12,
          headshotPercentage: 22,
          winPercentage: "51 (87)",
          level: 176,
          recentMatches: [{ result: "win", rr: 14 }, { result: "loss", rr: -10 }],
          featuredWeapons: {},
        },
        two: {
          puuid: "two",
          name: "Hidden Player",
          team: "Red",
          agent: "Jett",
          agentAsset: {
            name: "Jett",
            icon: "https://media.valorant-api.com/agents/add6443a-41bd-e414-f6ad-e58d267f4e95/displayicon.png",
            portrait: "https://media.valorant-api.com/agents/add6443a-41bd-e414-f6ad-e58d267f4e95/fullportrait.png",
          },
          rankAsset: {
            name: "IMMORTAL 1",
            icon: "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/24/largeicon.png",
            rr: 92,
          },
          peakRankAsset: {
            name: "RADIANT",
            icon: "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/27/largeicon.png",
          },
          previousRankAsset: {
            name: "ASCENDANT 3",
            icon: "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/23/largeicon.png",
          },
          kd: 1.58,
          headshotPercentage: 34,
          winPercentage: "61 (203)",
          level: 310,
          recentMatches: [
            { result: "loss", rr: -18 },
            { result: "loss", rr: -7 },
            { result: "win", rr: 24 },
            { result: "win", rr: 19 },
            { result: "loss", rr: -16 },
          ],
          featuredWeapons: {
            phantom: { weapon: "Phantom", skinDisplayName: "Spectrum Phantom" },
            vandal: { weapon: "Vandal", skinDisplayName: "Prime Vandal" },
            melee: { weapon: "Melee", skinDisplayName: "Melee" },
            operator: { weapon: "Operator", skinDisplayName: "Reaver Operator" },
          },
        },
      },
    };
  }

  document.addEventListener("click", (event) => {
    const target = event.target.closest("button");
    if (!target) {
      return;
    }

    if (target.dataset.view) {
      setView(target.dataset.view);
      return;
    }

    if (target.dataset.savePlayer) {
      savePlayerById(target.dataset.savePlayer);
      return;
    }

    if (target.dataset.removePlayer) {
      removeSavedPlayer(target.dataset.removePlayer);
      return;
    }
  });

  els.settingsList.addEventListener("change", (event) => {
    const input = event.target.closest("[data-setting]");
    if (!input) {
      return;
    }
    state.settings[input.dataset.setting] = input.checked;
    saveSettings();
    render();
  });

  els.resetSettingsButton.addEventListener("click", () => {
    state.settings = Object.assign({}, DEFAULT_SETTINGS);
    saveSettings();
    render();
  });

  els.clearSavedButton.addEventListener("click", () => {
    state.savedPlayers = [];
    saveSavedPlayers();
    renderSavedView();
  });

  if (new URLSearchParams(window.location.search).has("demo")) {
    setConnection("Demo", "status-live");
    state.heartbeat = demoHeartbeat();
    render();
  } else {
    render();
    connect();
  }
})();
