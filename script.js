document.documentElement.classList.add("js");
const COVERS = [
  "images/cover_midnight_ambient_1797267897526.jpg",
  "images/cover_analog_pulse_1797267897774.jpg",
  "images/cover_desert_groove_1797267894965.jpg",
  "images/cover_studio_sessions_1797267897292.jpg",
];
const DEFAULTS = [
  {
    id: "demo-1",
    title: "Midnight Ribbed Glass",
    artist: "Kaito & Sora",
    album: "Nocturne Sessions",
    duration: 18,
    sizeLabel: "1.6 MB",
    format: "WAV",
    cover: COVERS[0],
    sourceType: "builtin",
    preset: 0,
    liked: true,
    addedAt: 1,
  },
  {
    id: "demo-2",
    title: "Tangerine Concentric",
    artist: "Studio Monolith",
    album: "Analog Pulse Vol. 2",
    duration: 16,
    sizeLabel: "1.4 MB",
    format: "WAV",
    cover: COVERS[1],
    sourceType: "builtin",
    preset: 1,
    liked: false,
    addedAt: 2,
  },
  {
    id: "demo-3",
    title: "Copper Dusk Mirage",
    artist: "Dune Ensemble",
    album: "Horizon Tape",
    duration: 20,
    sizeLabel: "1.8 MB",
    format: "WAV",
    cover: COVERS[2],
    sourceType: "builtin",
    preset: 2,
    liked: true,
    addedAt: 3,
  },
  {
    id: "demo-4",
    title: "Warm VU Saturation",
    artist: "Alisher Synth Lab",
    album: "Console 04",
    duration: 18,
    sizeLabel: "1.6 MB",
    format: "WAV",
    cover: COVERS[3],
    sourceType: "builtin",
    preset: 3,
    liked: false,
    addedAt: 4,
  },
];
const DEF_PL = [
  {
    id: "pl-night",
    name: "Tungi Fokus",
    description: "Ish va chuqur diqqat uchun iliq analog ambient treklari.",
    cover: COVERS[0],
    trackIds: ["demo-1", "demo-3"],
  },
  {
    id: "pl-studio",
    name: "Studiyadagi Ritm",
    description: "Sintezator va ritmik pulslar to'plami.",
    cover: COVERS[3],
    trackIds: ["demo-2", "demo-4"],
  },
];
const $ = (s, p = document) => p.querySelector(s),
  $$ = (s, p = document) => [...p.querySelectorAll(s)],
  fmt = (s) =>
    Number.isFinite(s) && s >= 0
      ? `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`
      : "00:00";
const load = (k, fb) => {
    try {
      const r = localStorage.getItem(k);
      return r ? JSON.parse(r) : fb;
    } catch {
      return fb;
    }
  },
  save = (k, v) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {}
  };
let tracks = load("sonora_html_tracks", DEFAULTS),
  playlists = load("sonora_html_playlists", DEF_PL),
  target = { type: "library", view: "all" };
let searchQ = "",
  sortBy = "added",
  activeId = tracks[0]?.id || null,
  playing = false,
  shuffle = false,
  repeat = "off",
  rate = 1,
  muted = false,
  vol = 0.8;
let objUrl = null,
  menuId = null,
  editPlId = null,
  editTrId = null,
  plCov = COVERS[0],
  trCov = COVERS[0],
  ctx = null,
  analyser = null,
  wired = false;
const audio = $("#audio-el"),
  toast = (m) => {
    const e = $("#toast");
    e.textContent = m;
    e.classList.add("show");
    clearTimeout(toast.t);
    toast.t = setTimeout(() => e.classList.remove("show"), 2400);
  };
const dbOp = (mode, fn) =>
  new Promise((res) => {
    const q = indexedDB.open("sonora_html_audio", 1);
    q.onupgradeneeded = () =>
      q.result.objectStoreNames.contains("files") ||
      q.result.createObjectStore("files");
    q.onsuccess = () => {
      const tx = q.result.transaction("files", mode),
        r = fn(tx.objectStore("files"));
      tx.oncomplete = () => res(r?.result);
    };
    q.onerror = () => res(null);
  });
const makeWav = (p) => {
  const sr = 22050,
    dur = [18, 16, 20, 18][p % 4],
    n = sr * dur,
    buf = new ArrayBuffer(44 + n * 2),
    v = new DataView(buf),
    ch = [
      [220, 261.63, 329.63, 392],
      [130.81, 196, 246.94, 293.66],
      [196, 233.08, 293.66, 349.23],
      [110, 164.81, 220, 277.18],
    ][p % 4];
  [..."RIFF\0\0\0\0WAVEfmt \x10\0\0\0\x01\0\x01\0"].forEach((c, i) =>
    v.setUint8(i, c.charCodeAt(0)),
  );
  v.setUint32(4, 36 + n * 2, true);
  v.setUint32(24, sr, true);
  v.setUint32(28, sr * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  [..."data"].forEach((c, i) => v.setUint8(36 + i, c.charCodeAt(0)));
  v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const t = i / sr,
      pad = ch.reduce(
        (s, f, k) => s + Math.sin(6.283 * f * t) * (0.16 / (k + 1)),
        0,
      ),
      arp =
        Math.sin(6.283 * ch[Math.floor(t * (p === 1 ? 4 : 2)) % 4] * 2 * t) *
        Math.exp(-((t * (p === 1 ? 4 : 2)) % 1) * 5) *
        0.18;
    v.setInt16(
      44 + i * 2,
      Math.max(
        -0.9,
        Math.min(0.9, (pad + arp) * Math.min(1, t / 0.5, (dur - t) / 0.7)),
      ) * 32767,
      true,
    );
  }
  return new Blob([buf], { type: "audio/wav" });
};
const viewList = () => {
  const pl =
    target.type === "playlist"
      ? playlists.find((p) => p.id === target.id)
      : null;
  let l = pl
    ? pl.trackIds.map((id) => tracks.find((t) => t.id === id)).filter(Boolean)
    : target.view === "liked"
      ? tracks.filter((t) => t.liked)
      : target.view === "uploads"
        ? tracks.filter((t) => t.sourceType === "upload")
        : [...tracks];
  if (searchQ.trim())
    l = l.filter((t) =>
      `${t.title} ${t.artist} ${t.album}`
        .toLowerCase()
        .includes(searchQ.trim().toLowerCase()),
    );
  return pl && sortBy === "added" && !searchQ.trim()
    ? l
    : l.sort((a, b) =>
        sortBy === "title"
          ? a.title.localeCompare(b.title)
          : sortBy === "duration"
            ? b.duration - a.duration
            : b.addedAt - a.addedAt,
      );
};
const playTr = async (t) => {
  if (!t) return;
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  if (!wired) {
    ctx.createMediaElementSource(audio).connect(analyser);
    analyser.connect(ctx.destination);
    wired = true;
  }
  activeId = t.id;
  const blob =
    t.sourceType === "upload"
      ? await dbOp("readonly", (s) => s.get(t.id))
      : makeWav(t.preset || 0);
  if (!blob) return toast("Audio fayl topilmadi");
  if (objUrl) URL.revokeObjectURL(objUrl);
  audio.src = objUrl = URL.createObjectURL(blob);
  audio.volume = muted ? 0 : vol;
  audio.playbackRate = rate;
  await audio
    .play()
    .then(() => (playing = true))
    .catch(() => (playing = false));
  render();
};
const togglePlay = () => {
  const t = tracks.find((x) => x.id === activeId) || tracks[0];
  if (t)
    !audio.src
      ? playTr(t)
      : playing
        ? (audio.pause(), (playing = false), render())
        : audio
            .play()
            .then(() => ((playing = true), render()))
            .catch(() => {});
};
const step = (d) => {
  const q = viewList().length ? viewList() : tracks;
  if (!q.length) return;
  if (d === -1 && audio.currentTime > 3) return (audio.currentTime = 0);
  if (shuffle && q.length > 1 && d === 1)
    return playTr(
      q.filter((x) => x.id !== activeId)[
        Math.floor(Math.random() * (q.length - 1))
      ],
    );
  const i = q.findIndex((x) => x.id === activeId);
  playTr(q[d === 1 ? (i + 1) % q.length : i > 0 ? i - 1 : q.length - 1]);
};
const render = () => {
  save("sonora_html_tracks", tracks);
  save("sonora_html_playlists", playlists);
  $("#cnt-all").textContent = tracks.length;
  $("#cnt-liked").textContent = tracks.filter((t) => t.liked).length;
  $("#cnt-uploads").textContent = tracks.filter(
    (t) => t.sourceType === "upload",
  ).length;
  $$(".side-btn").forEach((b) =>
    b.classList.toggle(
      "active",
      target.type === "library" && b.dataset.view === target.view,
    ),
  );
  $("#playlist-nav").innerHTML = playlists
    .map(
      (p) =>
        `<div class="pl-item ${target.type === "playlist" && target.id === p.id ? "active" : ""}"><button type="button" class="pl-select" data-pl="${p.id}"><img src="${p.cover}" alt="${p.name}" referrerpolicy="no-referrer" /><div><span>${p.name}</span><small class="tabular">${p.trackIds.length} trek</small></div></button><div class="pl-item-actions"><button type="button" class="mini-icon" data-edit-pl="${p.id}">&#9998;</button><button type="button" class="mini-icon" data-del-pl="${p.id}">&times;</button></div></div>`,
    )
    .join("");
  const list = viewList(),
    pl =
      target.type === "playlist"
        ? playlists.find((p) => p.id === target.id)
        : null,
    info = pl
      ? [pl.name, pl.description || "Shaxsiy pleylist to'plami.", pl.cover]
      : {
          all: [
            "Barcha treklar",
            "Audio fayllarni yuklang, pleylistlar tuzing va studiya pultidan ijroni boshqaring.",
            COVERS[0],
          ],
          liked: [
            "Sevimli treklar",
            "Yurakcha bilan belgilangan eng yaxshi musiqalaringiz.",
            COVERS[1],
          ],
          uploads: [
            "Yuklangan fayllar",
            "Qurilmangizdan yuklangan shaxsiy audio kolleksiya.",
            COVERS[2],
          ],
        }[target.view];
  $("#stage-title").textContent = info[0];
  $("#stage-desc").textContent = info[1];
  $("#stage-cover").src = info[2];
  $("#stage-meta").textContent =
    `Audio Studiya · ${list.length} trek · ${fmt(list.reduce((s, t) => s + t.duration, 0))}`;
  $("#stage-disc").classList.toggle(
    "playing",
    playing && list.some((t) => t.id === activeId),
  );
  $("#track-list").innerHTML = list.length
    ? list
        .map(
          (t, i) =>
            `<div class="track-row ${t.id === activeId ? "playing" : ""}"><button type="button" class="track-num-btn tabular" data-play="${t.id}">${t.id === activeId && playing ? `<span class="eq-bars"><span></span><span></span><span></span></span>` : String(i + 1).padStart(2, "0")}</button><button type="button" class="track-main" data-play="${t.id}"><img src="${t.cover}" alt="${t.title}" referrerpolicy="no-referrer" /><div><strong>${t.title}</strong><span>${t.artist}</span></div></button><span class="track-album">${t.album}</span><span class="track-fmt tabular">${t.format} · ${t.sizeLabel}</span><span class="track-dur tabular">${fmt(t.duration)}</span><div class="track-acts">${pl ? `<button type="button" class="mini-icon" data-mv="${pl.id}:${t.id}:-1" ${i === 0 ? "disabled" : ""}>&#8593;</button><button type="button" class="mini-icon" data-mv="${pl.id}:${t.id}:1" ${i === list.length - 1 ? "disabled" : ""}>&#8595;</button>` : ""}<button type="button" class="mini-icon" data-like="${t.id}">${t.liked ? "♥" : "♡"}</button><button type="button" class="mini-icon" data-menu="${t.id}">+</button><button type="button" class="mini-icon" data-edit-tr="${t.id}">&#9998;</button><button type="button" class="mini-icon" data-del-tr="${t.id}">&times;</button>${menuId === t.id ? `<div class="pl-popover">${playlists.map((p) => `<button type="button" data-tpl="${p.id}:${t.id}"><span>${p.name}</span><span>${p.trackIds.includes(t.id) ? "✓" : "+"}</span></button>`).join("") || "<p class='muted-xs'>Pleylist yo'q</p>"}</div>` : ""}</div></div>`,
        )
        .join("")
    : `<p class="muted-xs" style="padding:36px;text-align:center">Bu yerda hozircha treklar yo'q. Audio fayl yuklang.</p>`;
  const act = tracks.find((t) => t.id === activeId) || tracks[0];
  if (act) {
    $("#hero-title").textContent = $("#dock-title").textContent = act.title;
    $("#hero-artist").textContent = $("#dock-artist").textContent = act.artist;
    $("#hero-format").textContent = `${act.format} · 44.1 kHz`;
    $("#hero-cover").src = $("#dock-cover").src = act.cover;
    $("#dock-like-btn").innerHTML = act.liked ? "&#9829;" : "&#9825;";
    $("#dock-like-btn").style.color = act.liked
      ? "var(--accent-hover)"
      : "var(--muted)";
  }
  $("#hero-vinyl").classList.toggle("spinning", playing);
  $(".dock-disc-wrap").classList.toggle("spinning", playing);
  $("#play-btn").innerHTML = $("#hero-play-btn").innerHTML = playing
    ? "&#10074;&#10074;"
    : "&#9654;";
  $("#shuffle-btn").classList.toggle("active", shuffle);
  $("#repeat-btn").classList.toggle("active", repeat !== "off");
  $("#repeat-btn").textContent = repeat === "one" ? "↻1" : "↻";
  $("#rate-btn").textContent = `${rate}x`;
  const q = list.length ? list : tracks;
  $("#queue-count").textContent = `${q.length} trek`;
  $("#queue-list").innerHTML = q
    .map(
      (t, i) =>
        `<button type="button" class="queue-row ${t.id === activeId ? "active" : ""}" data-play="${t.id}"><span class="tabular muted-xs">${i + 1}</span><img src="${t.cover}" alt="${t.title}" referrerpolicy="no-referrer" /><div style="flex:1;min-width:0"><strong style="display:block;font-size:.85rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${t.title}</strong><span class="muted-xs">${t.artist}</span></div><span class="tabular muted-xs">${fmt(t.duration)}</span></button>`,
    )
    .join("");
};
const upload = async (files) => {
  const list = [...(files || [])].filter(
    (f) =>
      f.type.startsWith("audio/") || /\.(mp3|wav|ogg|m4a|flac)$/i.test(f.name),
  );
  if (!list.length) return toast("Faqat audio fayllarni yuklang");
  for (let i = 0; i < list.length; i++) {
    const f = list[i],
      id = `up-${Date.now()}-${i}`,
      d = f.name.lastIndexOf("."),
      raw = d > 0 ? f.name.slice(0, d) : f.name,
      pts = raw.split(" - ");
    await dbOp("readwrite", (s) => s.put(f, id));
    const dur = await new Promise((r) => {
      const u = URL.createObjectURL(f),
        a = new Audio();
      a.onloadedmetadata = () => {
        URL.revokeObjectURL(u);
        r(Math.round(a.duration) || 180);
      };
      a.onerror = () => r(180);
      a.src = u;
    });
    tracks.unshift({
      id,
      title:
        pts.length > 1 ? pts.slice(1).join(" - ") : raw.replace(/[_-]+/g, " "),
      artist: pts.length > 1 ? pts[0] : "Yuklangan audio",
      album: "Shaxsiy yuklama",
      duration: dur,
      sizeLabel:
        f.size < 1048576
          ? `${Math.max(1, Math.round(f.size / 1024))} KB`
          : `${(f.size / 1048576).toFixed(1)} MB`,
      format: d > 0 ? f.name.slice(d + 1).toUpperCase() : "AUDIO",
      cover: COVERS[(tracks.length + i) % 4],
      sourceType: "upload",
      liked: false,
      addedAt: Date.now() + i,
    });
    if (target.type === "playlist")
      playlists = playlists.map((p) =>
        p.id === target.id ? { ...p, trackIds: [id, ...p.trackIds] } : p,
      );
  }
  toast(`${list.length} ta audio trek yuklandi`);
  render();
};
const pickCov = (el, cur, cb) => {
  el.innerHTML = COVERS.map(
    (c) =>
      `<button type="button" class="cover-opt ${c === cur ? "active" : ""}" data-cv="${c}"><img src="${c}" alt="Muqova" referrerpolicy="no-referrer" /></button>`,
  ).join("");
  $$(".cover-opt", el).forEach(
    (b) =>
      (b.onclick = () => {
        cb(b.dataset.cv);
        pickCov(el, b.dataset.cv, cb);
      }),
  );
};
const closeAll = () => {
  $("#modal-backdrop").hidden =
    $("#playlist-modal").hidden =
    $("#track-modal").hidden =
      true;
  $("#queue-drawer").classList.remove("open");
  $("#sidebar").classList.remove("open");
};
document.addEventListener("click", (e) => {
  if (!e.target.closest("[data-menu],.pl-popover") && menuId) {
    menuId = null;
    render();
  }
  const g = (a) => e.target.closest(`[${a}]`)?.getAttribute(a);
  if (g("data-view")) {
    target = { type: "library", view: g("data-view") };
    closeAll();
    render();
  }
  if (g("data-pl")) {
    target = { type: "playlist", id: g("data-pl") };
    closeAll();
    render();
  }
  if (g("data-play")) {
    const t = tracks.find((x) => x.id === g("data-play"));
    t && (t.id === activeId && audio.src ? togglePlay() : playTr(t));
  }
  if (g("data-demo"))
    playTr(tracks.find((x) => x.id === g("data-demo")) || tracks[0]);
  if (g("data-like")) {
    tracks = tracks.map((t) =>
      t.id === g("data-like") ? { ...t, liked: !t.liked } : t,
    );
    render();
  }
  if (g("data-menu")) {
    menuId = menuId === g("data-menu") ? null : g("data-menu");
    render();
  }
  if (g("data-tpl")) {
    const [p, t] = g("data-tpl").split(":");
    playlists = playlists.map((x) =>
      x.id === p
        ? {
            ...x,
            trackIds: x.trackIds.includes(t)
              ? x.trackIds.filter((k) => k !== t)
              : [...x.trackIds, t],
          }
        : x,
    );
    render();
  }
  if (g("data-mv")) {
    const [p, t, d] = g("data-mv").split(":");
    playlists = playlists.map((x) => {
      if (x.id !== p) return x;
      const i = x.trackIds.indexOf(t),
        j = i + Number(d),
        c = [...x.trackIds];
      if (j >= 0 && j < c.length) [c[i], c[j]] = [c[j], c[i]];
      return { ...x, trackIds: c };
    });
    render();
  }
  if (g("data-del-tr")) {
    const id = g("data-del-tr");
    if (target.type === "playlist")
      playlists = playlists.map((p) =>
        p.id === target.id
          ? { ...p, trackIds: p.trackIds.filter((x) => x !== id) }
          : p,
      );
    else {
      tracks = tracks.filter((t) => t.id !== id);
      playlists = playlists.map((p) => ({
        ...p,
        trackIds: p.trackIds.filter((x) => x !== id),
      }));
      dbOp("readwrite", (s) => s.delete(id));
      if (activeId === id) {
        audio.pause();
        playing = false;
        activeId = tracks[0]?.id || null;
      }
    }
    toast("O'chirildi");
    render();
  }
  if (g("data-edit-pl")) {
    const p = playlists.find((x) => x.id === g("data-edit-pl"));
    if (p) {
      editPlId = p.id;
      plCov = p.cover;
      $("#pl-modal-title").textContent = "Pleylistni tahrirlash";
      $("#pl-name-input").value = p.name;
      $("#pl-desc-input").value = p.description || "";
      pickCov($("#pl-cover-grid"), plCov, (c) => (plCov = c));
      $("#modal-backdrop").hidden = $("#playlist-modal").hidden = false;
    }
  }
  if (g("data-del-pl")) {
    playlists = playlists.filter((p) => p.id !== g("data-del-pl"));
    if (target.id === g("data-del-pl"))
      target = { type: "library", view: "all" };
    toast("Pleylist o'chirildi");
    render();
  }
  if (g("data-edit-tr")) {
    const t = tracks.find((x) => x.id === g("data-edit-tr"));
    if (t) {
      editTrId = t.id;
      trCov = t.cover;
      $("#tr-title-input").value = t.title;
      $("#tr-artist-input").value = t.artist;
      $("#tr-album-input").value = t.album;
      pickCov($("#tr-cover-grid"), trCov, (c) => (trCov = c));
      $("#modal-backdrop").hidden = $("#track-modal").hidden = false;
    }
  }
  if (g("data-pillar")) {
    $$(".pillar-tab,.pillar-panel").forEach((x) =>
      x.classList.remove("active"),
    );
    e.target.closest("[data-pillar]").classList.add("active");
    $(`[data-panel="${g("data-pillar")}"]`).classList.add("active");
  }
  if (
    e.target.closest("[data-close-modal]") ||
    e.target === $("#modal-backdrop")
  )
    closeAll();
});
$("#top-upload-btn").onclick =
  $("#side-upload-btn").onclick =
  $("#stage-upload-btn").onclick =
    () => $("#file-input").click();
$("#file-input").onchange = (e) => {
  upload(e.target.files);
  e.target.value = "";
};
$("#mobile-menu-btn").onclick = () => {
  $("#sidebar").classList.add("open");
  $("#modal-backdrop").hidden = false;
};
$("#sidebar-close-btn").onclick = $("#queue-close-btn").onclick = closeAll;
$("#new-playlist-btn").onclick = () => {
  editPlId = null;
  plCov = COVERS[0];
  $("#pl-modal-title").textContent = "Yangi pleylist yaratish";
  $("#pl-name-input").value = $("#pl-desc-input").value = "";
  pickCov($("#pl-cover-grid"), plCov, (c) => (plCov = c));
  $("#modal-backdrop").hidden = $("#playlist-modal").hidden = false;
};
$("#playlist-modal").onsubmit = (e) => {
  e.preventDefault();
  const n = $("#pl-name-input").value.trim(),
    d = $("#pl-desc-input").value.trim();
  if (editPlId)
    playlists = playlists.map((p) =>
      p.id === editPlId ? { ...p, name: n, description: d, cover: plCov } : p,
    );
  else {
    const id = `pl-${Date.now()}`;
    playlists.push({ id, name: n, description: d, cover: plCov, trackIds: [] });
    target = { type: "playlist", id };
  }
  closeAll();
  toast("Saqlandi");
  render();
};
$("#track-modal").onsubmit = (e) => {
  e.preventDefault();
  tracks = tracks.map((t) =>
    t.id === editTrId
      ? {
          ...t,
          title: $("#tr-title-input").value.trim() || t.title,
          artist: $("#tr-artist-input").value.trim() || t.artist,
          album: $("#tr-album-input").value.trim() || t.album,
          cover: trCov,
        }
      : t,
  );
  closeAll();
  toast("Yangilandi");
  render();
};
$("#play-btn").onclick = $("#hero-play-btn").onclick = togglePlay;
$("#play-all-btn").onclick = () => viewList()[0] && playTr(viewList()[0]);
$("#shuffle-play-btn").onclick = () => {
  const l = viewList();
  if (l.length) {
    shuffle = true;
    playTr(l[Math.floor(Math.random() * l.length)]);
  }
};
$("#prev-btn").onclick = () => step(-1);
$("#next-btn").onclick = () => step(1);
$("#shuffle-btn").onclick = () => {
  shuffle = !shuffle;
  render();
};
$("#repeat-btn").onclick = () => {
  repeat = repeat === "off" ? "all" : repeat === "all" ? "one" : "off";
  render();
};
$("#rate-btn").onclick = () => {
  rate = rate === 1 ? 1.25 : rate === 1.25 ? 1.5 : rate === 1.5 ? 0.75 : 1;
  audio.playbackRate = rate;
  render();
};
$("#mute-btn").onclick = () => {
  muted = !muted;
  audio.volume = muted ? 0 : vol;
  $("#mute-btn").innerHTML = muted ? "&#128263;" : "&#128266;";
};
$("#vol-bar").oninput = (e) => {
  vol = Number(e.target.value);
  muted = vol === 0;
  audio.volume = vol;
};
$("#seek-bar").oninput = (e) => (audio.currentTime = Number(e.target.value));
$("#dock-like-btn").onclick = () =>
  activeId &&
  ((tracks = tracks.map((t) =>
    t.id === activeId ? { ...t, liked: !t.liked } : t,
  )),
  render());
$("#queue-btn").onclick = () => {
  $("#queue-drawer").classList.add("open");
  $("#modal-backdrop").hidden = false;
};
$("#track-search").oninput = (e) => {
  searchQ = e.target.value;
  render();
};
$("#track-sort").onchange = (e) => {
  sortBy = e.target.value;
  render();
};
audio.ontimeupdate = () => {
  $("#time-cur").textContent = fmt(audio.currentTime);
  $("#seek-bar").value = audio.currentTime;
};
audio.onloadedmetadata = () => {
  $("#time-dur").textContent = fmt(audio.duration);
  $("#seek-bar").max = audio.duration || 100;
};
audio.onended = () =>
  repeat === "one"
    ? ((audio.currentTime = 0), audio.play())
    : repeat === "all" || viewList().length > 1
      ? step(1)
      : ((playing = false), render());
document.ondragover = (e) => {
  e.preventDefault();
  $("#drop-overlay").hidden = false;
};
document.ondragleave = (e) => {
  if (e.target === document.documentElement) $("#drop-overlay").hidden = true;
};
document.ondrop = (e) => {
  e.preventDefault();
  $("#drop-overlay").hidden = true;
  upload(e.dataTransfer.files);
};
document.onkeydown = (e) => {
  if (!["INPUT", "SELECT"].includes(e.target.tagName) && e.code === "Space") {
    e.preventDefault();
    togglePlay();
  }
  if (e.code === "Escape") closeAll();
};
if ($("#zip-download-btn"))
  $("#zip-download-btn").onclick = (e) => {
    e.preventDefault();
    fetch("/sonora-music-site.zip")
      .then((r) => r.blob())
      .then((b) => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(b);
        a.download = "sonora-music-site.zip";
        a.click();
      })
      .catch(() => (location.href = "/sonora-music-site.zip"));
  };
const vc = $("#viz-canvas"),
  vx = vc.getContext("2d"),
  bins = new Uint8Array(64);
let ph = 0;
(function draw() {
  const w = vc.clientWidth,
    h = vc.clientHeight;
  if (w && h) {
    if (vc.width !== w) {
      vc.width = w;
      vc.height = h;
    }
    vx.clearRect(0, 0, w, h);
    if (analyser && playing) analyser.getByteFrequencyData(bins);
    ph += playing ? 0.09 : 0.02;
    for (let i = 0; i < 24; i++) {
      const bh = Math.max(
        3,
        (playing && analyser
          ? Math.max(0.12, bins[i] / 255)
          : 0.14 + 0.12 * Math.sin(ph + i * 0.4)) * h,
      );
      vx.fillStyle = playing ? "#fb923c" : "rgba(244,242,238,0.28)";
      vx.fillRect(i * ((w - 69) / 24 + 3), h - bh, (w - 69) / 24, bh);
    }
  }
  requestAnimationFrame(draw);
})();
const io = new IntersectionObserver(
  (es) =>
    es.forEach(
      (x) =>
        x.isIntersecting &&
        (x.target.classList.add("visible"), io.unobserve(x.target)),
    ),
  { threshold: 0.08 },
);
$$(".reveal").forEach((e) => io.observe(e));
render();
