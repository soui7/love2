(() => {
  const STORAGE_KEY = "equal_love_custom_songs_v1";
  const BEST_STREAK_KEY = "equal_love_best_streak_v1";

  let customSongs = loadCustomSongs();
  let localSongs = []; // Session-only File object URLs

  let settings = {
    mode: "normal", // "normal" | "sudden"
    count: 10,
    duration: 5,
    startMode: "random", // "random" | "beginning"
    mvMode: "continue"
  };

  let quizState = {
    questions: [],
    index: 0,
    score: 0,
    answered: false,
    failed: false,
    currentIntroStart: 0,
    history: []
  };

  let ytPlayer = null;
  let ytReady = false;
  let pendingPlay = null;
  let introTimer = null;

  // DOM
  const screens = {
    start: document.getElementById("screen-start"),
    quiz: document.getElementById("screen-quiz"),
    result: document.getElementById("screen-result")
  };

  const totalSongsCountEl = document.getElementById("total-songs-count");
  const qProgressEl = document.getElementById("q-progress");
  const qProgressBarEl = document.getElementById("q-progress-bar");
  const qScoreEl = document.getElementById("q-score");
  const introVeilEl = document.getElementById("intro-veil");
  const vinylDiscEl = document.getElementById("vinyl-disc");
  const equalizerEl = document.getElementById("equalizer");
  const veilStatusEl = document.getElementById("veil-status");
  const choicesGridEl = document.getElementById("choices-grid");
  const answerPanelEl = document.getElementById("answer-panel");
  const answerResultEl = document.getElementById("answer-result");
  const answerTitleEl = document.getElementById("answer-title");
  const answerMetaEl = document.getElementById("answer-meta");
  const quizBottomBarEl = document.getElementById("quiz-bottom-bar");
  const localVideoEl = document.getElementById("local-video");

  function getAllSongs() {
    return [...window.DEFAULT_SONGS, ...customSongs, ...localSongs];
  }

  function loadCustomSongs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveCustomSongs() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(customSongs));
  }

  function updateSongCountUI() {
    totalSongsCountEl.textContent = getAllSongs().length;
  }

  function showScreen(name) {
    Object.values(screens).forEach((el) => el.classList.remove("active"));
    screens[name].classList.add("active");
  }

  // Segmented controls
  function bindSegmented(containerId, key) {
    const container = document.getElementById(containerId);
    container.addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      container.querySelectorAll(".seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const val = btn.dataset.value;
      if (key === "mode" || key === "mvMode" || key === "startMode") {
        settings[key] = val;
      } else {
        settings[key] = val === "all" ? "all" : Number(val);
      }
      if (key === "mode") {
        document.getElementById("setting-count-box").classList.toggle("is-disabled", val === "sudden");
      }
    });
  }

  bindSegmented("opt-mode", "mode");
  bindSegmented("opt-count", "count");
  bindSegmented("opt-duration", "duration");
  bindSegmented("opt-start-mode", "startMode");
  bindSegmented("opt-mv-mode", "mvMode");

  // Load YouTube IFrame API
  function loadYouTubeAPI() {
    if (window.YT && window.YT.Player) {
      initYTPlayer();
      return;
    }
    const tag = document.createElement("script");
    tag.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(tag);
  }

  window.onYouTubeIframeAPIReady = function () {
    initYTPlayer();
  };

  function initYTPlayer() {
    if (ytPlayer) return;
    ytPlayer = new YT.Player("yt-player", {
      width: "100%",
      height: "100%",
      playerVars: {
        autoplay: 0,
        controls: 1,
        rel: 0,
        modestbranding: 1,
        playsinline: 1
      },
      events: {
        onReady: () => {
          ytReady = true;
          if (pendingPlay) {
            const fn = pendingPlay;
            pendingPlay = null;
            fn();
          }
        },
        onStateChange: handleYTStateChange,
        onError: () => {
          veilStatusEl.textContent = "動画の読み込みに失敗しました（スキップ可）";
          setPlayingVisual(false);
        }
      }
    });
  }

  function handleYTStateChange(event) {
    if (quizState.answered) return;
    if (event.data === YT.PlayerState.PLAYING) {
      setPlayingVisual(true);
      startIntroCountdown();
    } else if (event.data === YT.PlayerState.PAUSED || event.data === YT.PlayerState.ENDED) {
      setPlayingVisual(false);
    }
  }

  function setPlayingVisual(isPlaying) {
    vinylDiscEl.classList.toggle("spinning", isPlaying);
    equalizerEl.classList.toggle("active", isPlaying);
  }

  function clearIntroTimer() {
    if (introTimer) {
      clearTimeout(introTimer);
      introTimer = null;
    }
  }

  function startIntroCountdown() {
    clearIntroTimer();
    const sec = settings.duration;
    veilStatusEl.textContent = `イントロ再生中...（${sec}秒）`;
    introTimer = setTimeout(() => {
      if (quizState.answered) return;
      pauseCurrentMedia();
      setPlayingVisual(false);
      veilStatusEl.textContent = "イントロ終了！曲名を選んでください";
    }, sec * 1000);
  }

  function pauseCurrentMedia() {
    const song = quizState.questions[quizState.index];
    if (!song) return;
    if (song.type === "local") {
      localVideoEl.pause();
    } else if (ytPlayer && ytReady && typeof ytPlayer.pauseVideo === "function") {
      ytPlayer.pauseVideo();
    }
  }

  function stopAllMedia() {
    clearIntroTimer();
    localVideoEl.pause();
    localVideoEl.removeAttribute("src");
    localVideoEl.classList.add("hidden");
    if (ytPlayer && ytReady && typeof ytPlayer.stopVideo === "function") {
      ytPlayer.stopVideo();
    }
  }

  function playIntro(song) {
    clearIntroTimer();
    setPlayingVisual(false);
    veilStatusEl.textContent = "イントロを読み込み中...";

    const ytEl = document.getElementById("yt-player");

    if (song.type === "local") {
      if (ytEl) ytEl.classList.add("hidden");
      localVideoEl.classList.remove("hidden");
      localVideoEl.src = song.url;
      localVideoEl.currentTime = quizState.currentIntroStart;
      localVideoEl.play().then(() => {
        setPlayingVisual(true);
        startIntroCountdown();
      }).catch(() => {
        veilStatusEl.textContent = "「もう一度イントロを聴く」を押して再生してください";
      });
    } else {
      localVideoEl.pause();
      localVideoEl.classList.add("hidden");
      if (ytEl) ytEl.classList.remove("hidden");

      const run = () => {
        ytPlayer.loadVideoById({
          videoId: song.id,
          startSeconds: quizState.currentIntroStart
        });
      };

      if (ytReady && ytPlayer && typeof ytPlayer.loadVideoById === "function") {
        run();
      } else {
        pendingPlay = run;
      }
    }
  }

  function revealAndPlayMV(song) {
    clearIntroTimer();
    setPlayingVisual(false);
    introVeilEl.classList.add("revealed");

    if (song.type === "local") {
      if (settings.mvMode === "restart") {
        localVideoEl.currentTime = 0;
      }
      localVideoEl.play().catch(() => {});
    } else if (ytPlayer && ytReady) {
      if (settings.mvMode === "restart") {
        ytPlayer.seekTo(0, true);
      }
      ytPlayer.playVideo();
    }
  }

  function shuffle(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function startQuiz() {
    const all = getAllSongs();
    if (all.length < 4) {
      alert("クイズには最低4曲必要です。");
      return;
    }

    const total =
      settings.mode === "sudden" || settings.count === "all"
        ? all.length
        : Math.min(settings.count, all.length);

    quizState = {
      questions: shuffle(all).slice(0, total),
      index: 0,
      score: 0,
      answered: false,
      failed: false,
      history: []
    };

    showScreen("quiz");
    loadQuestion();
  }

  function loadQuestion() {
    const song = quizState.questions[quizState.index];
    const total = quizState.questions.length;

    quizState.answered = false;
    quizState.currentIntroStart =
      settings.startMode === "random"
        ? Math.floor(Math.random() * 110) + 25
        : song.introStart || 0;
    introVeilEl.classList.remove("revealed");
    answerPanelEl.classList.add("hidden");
    quizBottomBarEl.classList.remove("hidden");

    if (settings.mode === "sudden") {
      qProgressEl.textContent = `サドンデス ${quizState.index + 1}問目`;
      qProgressBarEl.style.width = `${(quizState.index / total) * 100}%`;
    } else {
      qProgressEl.textContent = `Q${quizState.index + 1} / ${total}`;
      qProgressBarEl.style.width = `${(quizState.index / total) * 100}%`;
    }
    qScoreEl.textContent = quizState.score;

    // Build 4 choices
    const others = shuffle(getAllSongs().filter((s) => s.title !== song.title)).slice(0, 3);
    const choices = shuffle([song, ...others]);

    choicesGridEl.innerHTML = "";
    choices.forEach((choice) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice-btn";
      btn.textContent = choice.title;
      btn.addEventListener("click", () => handleAnswer(choice, btn));
      choicesGridEl.appendChild(btn);
    });

    playIntro(song);
  }

  function handleAnswer(selectedChoice, clickedBtn) {
    if (quizState.answered) return;
    quizState.answered = true;

    const correctSong = quizState.questions[quizState.index];
    const isCorrect = selectedChoice && selectedChoice.title === correctSong.title;

    if (isCorrect) {
      quizState.score += 1;
      qScoreEl.textContent = quizState.score;
    } else if (settings.mode === "sudden") {
      quizState.failed = true;
    }

    quizState.history.push({
      song: correctSong,
      correct: isCorrect
    });

    // Highlight choices
    choicesGridEl.querySelectorAll(".choice-btn").forEach((btn) => {
      btn.disabled = true;
      if (btn.textContent === correctSong.title) {
        btn.classList.add("correct");
      } else if (clickedBtn && btn === clickedBtn && !isCorrect) {
        btn.classList.add("wrong");
      }
    });

    // Show answer + MV
    answerResultEl.textContent = isCorrect ? "正解！" : selectedChoice ? "ざんねん…" : "答え";
    answerResultEl.className = `answer-result ${isCorrect ? "ok" : "ng"}`;
    answerTitleEl.textContent = correctSong.title;
    answerMetaEl.textContent = correctSong.meta || correctSong.single || "＝LOVE";
    answerPanelEl.classList.remove("hidden");
    quizBottomBarEl.classList.add("hidden");

    const nextBtn = document.getElementById("next-question-btn");
    const isLast = quizState.index + 1 >= quizState.questions.length;
    if (settings.mode === "sudden" && quizState.failed) {
      nextBtn.textContent = "サドンデス終了・結果を見る →";
    } else if (isLast) {
      nextBtn.textContent = "結果を見る →";
    } else {
      nextBtn.textContent = "次の問題へ →";
    }

    revealAndPlayMV(correctSong);
  }

  function showResults() {
    stopAllMedia();
    showScreen("result");

    const total = quizState.questions.length;
    const correct = quizState.score;
    const resultBadgeEl = document.getElementById("result-badge");
    const resultHeadlineEl = document.getElementById("result-headline");
    const resultScoreBigEl = document.getElementById("result-score-big");
    qProgressBarEl.style.width = "100%";

    if (settings.mode === "sudden") {
      const prevBest = Number(localStorage.getItem(BEST_STREAK_KEY) || 0);
      const best = Math.max(prevBest, correct);
      localStorage.setItem(BEST_STREAK_KEY, String(best));

      resultBadgeEl.textContent = "SUDDEN DEATH";
      resultHeadlineEl.textContent = !quizState.failed && correct === total ? "全曲制覇パーフェクト！" : "サドンデス終了！";
      resultScoreBigEl.innerHTML = `連続正解: <span>${correct}</span> 問`;

      let comment = `自己ベスト: ${best} 問連続正解`;
      if (!quizState.failed && correct === total) {
        comment = `収録全${total}曲をノーミスで完走！自己ベスト: ${best} 問`;
      } else if (correct >= prevBest && correct > 0) {
        comment = `自己ベスト更新！（${best} 問連続正解）`;
      }
      document.getElementById("result-comment").textContent = comment;
    } else {
      const rate = Math.round((correct / total) * 100);
      resultBadgeEl.textContent = "RESULT";
      resultHeadlineEl.textContent = "結果発表！";
      resultScoreBigEl.innerHTML = `<span id="result-correct">${correct}</span> / <span id="result-total">${total}</span> 問正解`;

      let comment = "＝LOVEのMV、ぜひまた聴き返してみてください！";
      if (rate === 100) comment = "全問正解！完璧なイコラブマスターです！";
      else if (rate >= 80) comment = "すごい！かなりのイコラブ通ですね！";
      else if (rate >= 50) comment = "ナイスチャレンジ！MVを聴いてさらに極めよう！";
      document.getElementById("result-comment").textContent = comment;
    }

    const historyEl = document.getElementById("history-list");
    historyEl.innerHTML = "";
    quizState.history.forEach((item, idx) => {
      const row = document.createElement("div");
      row.className = "history-item";
      const left = document.createElement("div");
      left.innerHTML = `<span class="mark ${item.correct ? "ok" : "ng"}">${item.correct ? "○" : "×"}</span> ${idx + 1}. ${escapeHtml(item.song.title)}`;
      row.appendChild(left);

      if (item.song.type === "youtube") {
        const link = document.createElement("a");
        link.href = `https://www.youtube.com/watch?v=${item.song.id}`;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "YouTubeで開く ↗";
        row.appendChild(link);
      }
      historyEl.appendChild(row);
    });
  }

  function escapeHtml(str) {
    return str.replace(/[&<>"']/g, (c) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c]));
  }

  // Event Listeners
  document.getElementById("start-quiz-btn").addEventListener("click", startQuiz);
  document.getElementById("replay-intro-btn").addEventListener("click", () => {
    const song = quizState.questions[quizState.index];
    if (song) playIntro(song);
  });
  document.getElementById("give-up-btn").addEventListener("click", () => handleAnswer(null, null));
  document.getElementById("quit-quiz-btn").addEventListener("click", () => {
    stopAllMedia();
    showScreen("start");
  });
  document.getElementById("mv-restart-btn").addEventListener("click", () => {
    const song = quizState.questions[quizState.index];
    if (!song) return;
    if (song.type === "local") {
      localVideoEl.currentTime = 0;
      localVideoEl.play().catch(() => {});
    } else if (ytPlayer && ytReady) {
      ytPlayer.seekTo(0, true);
      ytPlayer.playVideo();
    }
  });
  document.getElementById("next-question-btn").addEventListener("click", () => {
    if ((settings.mode === "sudden" && quizState.failed) || quizState.index + 1 >= quizState.questions.length) {
      showResults();
    } else {
      quizState.index += 1;
      loadQuestion();
    }
  });
  document.getElementById("retry-btn").addEventListener("click", startQuiz);
  document.getElementById("back-home-btn").addEventListener("click", () => showScreen("start"));

  // Modals
  function openModal(id) {
    document.getElementById(id).classList.remove("hidden");
  }
  function closeModal(id) {
    document.getElementById(id).classList.add("hidden");
  }

  document.getElementById("open-adinfo-btn").addEventListener("click", () => openModal("modal-adinfo"));
  document.getElementById("open-custom-btn").addEventListener("click", () => {
    renderSongList();
    openModal("modal-custom");
  });

  document.querySelectorAll("[data-close]").forEach((el) => {
    el.addEventListener("click", () => closeModal(el.dataset.close));
  });

  // Custom song management
  function extractYouTubeId(input) {
    const trimmed = input.trim();
    if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
    try {
      const url = new URL(trimmed);
      if (url.hostname.includes("youtu.be")) {
        return url.pathname.replace("/", "").slice(0, 11);
      }
      if (url.searchParams.get("v")) {
        return url.searchParams.get("v").slice(0, 11);
      }
      const parts = url.pathname.split("/");
      const embedIdx = parts.indexOf("embed");
      if (embedIdx !== -1 && parts[embedIdx + 1]) return parts[embedIdx + 1].slice(0, 11);
    } catch {
      return null;
    }
    return null;
  }

  function renderSongList() {
    const all = getAllSongs();
    document.getElementById("modal-song-count").textContent = all.length;
    const ul = document.getElementById("song-list-ul");
    ul.innerHTML = "";
    all.forEach((song) => {
      const li = document.createElement("li");
      const tag = song.type === "local" ? "ローカル" : song.custom ? "追加YouTube" : song.single || "公式";
      li.innerHTML = `<span><strong>${escapeHtml(song.title)}</strong> <small>(${escapeHtml(tag)})</small></span>`;
      if (song.custom) {
        const del = document.createElement("button");
        del.type = "button";
        del.className = "btn btn-ghost btn-sm";
        del.textContent = "削除";
        del.addEventListener("click", () => {
          customSongs = customSongs.filter((s) => s.id !== song.id);
          saveCustomSongs();
          updateSongCountUI();
          renderSongList();
        });
        li.appendChild(del);
      }
      ul.appendChild(li);
    });
  }

  document.getElementById("add-yt-song-btn").addEventListener("click", () => {
    const titleInput = document.getElementById("custom-title-input");
    const urlInput = document.getElementById("custom-url-input");
    const msg = document.getElementById("custom-msg");

    const title = titleInput.value.trim();
    const vid = extractYouTubeId(urlInput.value);
    if (!title || !vid) {
      msg.textContent = "曲名と正しいYouTube URL（または11桁の動画ID）を入力してください。";
      return;
    }

    customSongs.push({
      id: vid,
      title,
      single: "カスタム",
      meta: "追加されたYouTube MV",
      type: "youtube",
      introStart: 0,
      custom: true
    });
    saveCustomSongs();
    updateSongCountUI();
    renderSongList();
    titleInput.value = "";
    urlInput.value = "";
    msg.textContent = `「${title}」を追加しました！`;
  });

  document.getElementById("local-file-input").addEventListener("change", (e) => {
    const files = Array.from(e.target.files || []);
    const msg = document.getElementById("custom-msg");
    if (!files.length) return;

    files.forEach((file) => {
      const title = file.name.replace(/\.[^/.]+$/, "");
      localSongs.push({
        id: `local-${Date.now()}-${Math.random()}`,
        title,
        single: "ローカル",
        meta: "ローカルファイル再生（広告なし）",
        type: "local",
        url: URL.createObjectURL(file),
        introStart: 0
      });
    });

    updateSongCountUI();
    renderSongList();
    msg.textContent = `${files.length}件のローカルファイルを追加しました！`;
    e.target.value = "";
  });

  // Init
  updateSongCountUI();
  loadYouTubeAPI();
})();
