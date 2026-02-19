const TTL_MS = 1000 * 60 * 60 * 24; // 24 hours
const CACHE_PREFIX = "pokeapi_cache_v1:";
const memCache = new Map();

const $ = (sel) => document.querySelector(sel);

const pokemonInput = $("#pokemonInput");
const submitBtn = $("#submitBtn");
const statusEl = $("#status");

const pokemonPanel = $("#pokemonPanel");
const pokemonImg = $("#pokemonImg");
const pokemonNamePill = $("#pokemonNamePill");
const pokemonIdPill = $("#pokemonIdPill");
const pokemonTypePill = $("#pokemonTypePill");

const pokemonAudio = $("#pokemonAudio");
const audioHint = $("#audioHint");

const moveSelects = [$("#move1"), $("#move2"), $("#move3"), $("#move4")];

const addTeamBtn = $("#addTeamBtn");
const clearCurrentBtn = $("#clearCurrentBtn");
clearCurrentBtn.style.display = "none";


const teamList = $("#teamList");
const teamCount = $("#teamCount");
const clearTeamBtn = $("#clearTeamBtn");
clearTeamBtn.style.display = "none";


let currentPokemon = null;
let team = [];

/* Cache Key */
function cacheKey(url) {
  return CACHE_PREFIX + url;
}

function getCached(url) {
  const mem = memCache.get(url);
  if (mem && Date.now() - mem.ts <= TTL_MS) return mem.data;

  try {
    const raw = localStorage.getItem(cacheKey(url));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || Date.now() - parsed.ts > TTL_MS) return null;
    memCache.set(url, parsed);
    return parsed.data;
  } catch {
    return null;
  }
}

function setCached(url, data) {
  const record = { ts: Date.now(), data };
  memCache.set(url, record);
  try {
    localStorage.setItem(cacheKey(url), JSON.stringify(record));
  } catch {
  }
}

/* Cache Fetch */
function cachedFetchJson(url) {
  const cached = getCached(url);
  if (cached) {
    return Promise.resolve({ data: cached, fromCache: true });
  }
  return fetch(url, { cache: "no-store" })
    .then(response => {
      if (!response.ok) throw new Error("Pokemon not found (HTTP " + response.status + ")");
      return response.json();
    })
    .then(myJSONDocument => {
      setCached(url, myJSONDocument);
      return { data: myJSONDocument, fromCache: false };
    });
}

/* UI helpers */
function setStatus(msg, type = "") {
  statusEl.textContent = msg || "";
  statusEl.className = "status" + (type ? " " + type : "");
}

function normalizeQuery(q) {
  return String(q || "").trim().toLowerCase();
}

function titleCase(s) {
  return s ? s[0].toUpperCase() + s.slice(1) : "";
}

function getTypesText(doc) {
  const types = (doc.types || [])
    .slice()
    .sort((a, b) => (a.slot ?? 999) - (b.slot ?? 999))
    .map(t => t.type && t.type.name)
    .filter(Boolean);

  return types.length ? types.map(titleCase).join(" / ") : "Unknown";
}

function pickSprite(doc) {
  return (
    doc?.sprites?.other?.["official-artwork"]?.front_default ||
    doc?.sprites?.front_default ||
    ""
  );
}

function pickCryUrl(doc) {
  return (doc?.cries?.latest || doc?.cries?.legacy || "");
}

function fillMoveSelect(selectEl, moves) {
  selectEl.innerHTML = "";

  const blank = document.createElement("option");
  blank.value = "";
  blank.textContent = "Select a move";
  selectEl.appendChild(blank);

  moves.forEach(move => {
    const opt = document.createElement("option");
    opt.value = move;
    opt.textContent = titleCase(move.replaceAll("-", " "));
    selectEl.appendChild(opt);
  });

  selectEl.value = "";
}

function clearCurrentPokemonUI() {
  pokemonPanel.hidden = true;
  pokemonImg.removeAttribute("src");
  pokemonImg.alt = "";
  pokemonImg.style.display = "none";
  pokemonNamePill.textContent = "Name";
  pokemonIdPill.textContent = "#";
  pokemonTypePill.textContent = "Types";

  pokemonAudio.removeAttribute("src");
  pokemonAudio.load();
  audioHint.textContent = "";

  moveSelects.forEach(s => (s.innerHTML = ""));
  addTeamBtn.disabled = true;
  currentPokemon = null;
}

/* JSON */
function processJSON(myJSONDocument) {
  currentPokemon = {
    id: myJSONDocument.id,
    name: myJSONDocument.name,
    typesText: getTypesText(myJSONDocument),
    sprite: pickSprite(myJSONDocument),
    cryUrl: pickCryUrl(myJSONDocument),
    moves: (myJSONDocument.moves || [])
      .map(m => m.move && m.move.name)
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b))
  };


pokemonPanel.hidden = false;
clearCurrentBtn.style.display = "inline-block";
pokemonNamePill.textContent = titleCase(currentPokemon.name);
pokemonIdPill.textContent = "#" + currentPokemon.id;
pokemonTypePill.textContent = currentPokemon.typesText;

if (currentPokemon.sprite) {
    pokemonImg.src = currentPokemon.sprite;
    pokemonImg.alt = currentPokemon.name;
    pokemonImg.style.display = "block";
} else {
    pokemonImg.removeAttribute("src");
    pokemonImg.alt = "No sprite available";
}

if (currentPokemon.cryUrl) {
    pokemonAudio.src = currentPokemon.cryUrl;
    pokemonAudio.load();
    audioHint.textContent = "";
} else {
    pokemonAudio.removeAttribute("src");
    pokemonAudio.load();
    audioHint.textContent = "No cry audio available for this Pokémon.";
}

if (currentPokemon.moves.length) {
    moveSelects.forEach(sel => fillMoveSelect(sel, currentPokemon.moves));
    addTeamBtn.disabled = false;
} else {
    moveSelects.forEach(sel => {
    sel.innerHTML = `<option value="">No moves available</option>`;
});
addTeamBtn.disabled = true;
}
}

/* Team */
function getSelectedMoves() {
  return moveSelects.map(s => s.value).filter(Boolean);
}

function validateMoves(moves) {
  if (moves.length !== 4) return "Please select 4 moves.";
  if (new Set(moves).size !== 4) return "Please select 4 different moves (no duplicates).";
  return "";
}

function renderTeam() {
    teamList.innerHTML = "";
    teamCount.textContent = String(team.length);
  
    if (team.length > 0) {
      clearTeamBtn.style.display = "inline-block";
    } else {
      clearTeamBtn.style.display = "none";
    }
  
    if (team.length === 0) {
      const p = document.createElement("p");
      p.className = "tiny";
      p.textContent = "No Pokemon fetch yet";
      teamList.appendChild(p);
      return;
    }
  
    team.forEach((member, idx) => {
      const card = document.createElement("div");
      card.className = "teamCard";
  
      card.innerHTML = `
        <img src="${member.sprite}" alt="${member.name}">
        <div>
          <h3>${member.name.charAt(0).toUpperCase() + member.name.slice(1)} #${member.id}</h3>
          <div class="tiny">${member.typesText}</div>
          <ul>
            ${member.moves.map(m => `<li>${m}</li>`).join("")}
          </ul>
        </div>
        <button class="bad removeBtn">Remove</button>
      `;
  
      card.querySelector(".removeBtn").addEventListener("click", function () {
        team.splice(idx, 1);
        renderTeam();
      });
  
      teamList.appendChild(card);
    });
  }  

/* Events */
submitBtn.addEventListener("click", function () {
  const query = normalizeQuery(pokemonInput.value);
  if (!query) {
    setStatus("Enter a Pokemon name or ID first", "error");
    return;
  }

  setStatus("Loading…", "");
  submitBtn.disabled = true;
  addTeamBtn.disabled = true;

  const url = "https://pokeapi.co/api/v2/pokemon/" + encodeURIComponent(query);

  cachedFetchJson(url)
    .then(({ data, fromCache }) => {
      console.log("Fetched JSON:", data); // you WILL see this
      processJSON(data);
      setStatus(
        `Loaded ${titleCase(data.name)} (${fromCache ? "from cache" : "from network"}).`,
        "ok"
      );
    })
    .catch(err => {
      console.error(err);
      clearCurrentPokemonUI();
      clearCurrentBtn.style.display = "none";
      setStatus("Pokemon is not found. Check your spelling or try an ID (any #).", "error");
    })
    .finally(() => {
      submitBtn.disabled = false;
    });
});

addTeamBtn.addEventListener("click", function () {
  if (!currentPokemon) return;

  if (team.length >= 6) {
    setStatus("Your team is full (6 max). Clear or remove one.", "error");
    return;
  }

  const selectedMoves = getSelectedMoves();
  const err = validateMoves(selectedMoves);
  if (err) {
    setStatus(err, "error");
    return;
  }

  team.push({
    id: currentPokemon.id,
    name: currentPokemon.name,
    sprite: currentPokemon.sprite,
    typesText: currentPokemon.typesText,
    cryUrl: currentPokemon.cryUrl,
    moves: selectedMoves
  });

  renderTeam();
  setStatus(`${titleCase(currentPokemon.name)} added to team`, "ok");
});

clearCurrentBtn.addEventListener("click", function () {
    clearCurrentPokemonUI();
    pokemonInput.value = "";
    clearCurrentBtn.style.display = "none";
  });  

clearTeamBtn.addEventListener("click", function () {
  team = [];
  renderTeam();
  setStatus("Team is cleared.", "ok");
});

renderTeam();
clearCurrentPokemonUI();
