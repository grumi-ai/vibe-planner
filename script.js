const STORAGE_KEY = "summerStudyPlannerData";
const todayKey = new Date().toISOString().slice(0, 10);

const defaultData = {
  studyNotes: [],
  codeNotes: [],
  markdownNotes: [],
  images: [],
  timerStats: {
    date: todayKey,
    totalStudyMinutes: 0,
    pomodoroCount: 0
  }
};

let appData = loadData();
let timerType = "normal";
let timerMode = "normal";
let remainingTime = 30 * 60;
let initialTime = 30 * 60;
let timerInterval = null;
let isRunning = false;
let currentFocusSessionSeconds = 0;

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => document.querySelectorAll(selector);

function loadData() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return structuredClone(defaultData);

  try {
    const parsed = JSON.parse(saved);
    const merged = {
      ...structuredClone(defaultData),
      ...parsed,
      timerStats: {
        ...structuredClone(defaultData.timerStats),
        ...(parsed.timerStats || {})
      }
    };

    if (merged.timerStats.date !== todayKey) {
      merged.timerStats = structuredClone(defaultData.timerStats);
    }

    return merged;
  } catch (error) {
    console.error("저장 데이터 로드 실패:", error);
    return structuredClone(defaultData);
  }
}

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
}

function formatDate(date) {
  return new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long"
  }).format(date);
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const secs = (seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${secs}`;
}

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function convertMarkdown(text) {
  const escaped = escapeHtml(text);
  let html = escaped;

  html = html.replace(/```([\s\S]*?)```/g, (_, code) => `<pre><code>${code.trim()}</code></pre>`);
  html = html.replace(/^### (.*$)/gim, "<h3>$1</h3>");
  html = html.replace(/^## (.*$)/gim, "<h2>$1</h2>");
  html = html.replace(/^# (.*$)/gim, "<h1>$1</h1>");
  html = html.replace(/\*\*(.*?)\*\*/gim, "<strong>$1</strong>");
  html = html.replace(/\*(.*?)\*/gim, "<em>$1</em>");
  html = html.replace(/^- (.*$)/gim, "<li>$1</li>");
  html = html.replace(/(<li>.*<\/li>)/gims, "<ul>$1</ul>");
  html = html.replace(/\n/g, "<br>");

  return html || "<p>마크다운 미리보기가 여기에 표시됩니다.</p>";
}

function updateTodayDate() {
  $("#todayDate").textContent = formatDate(new Date());
}

function switchView(viewId) {
  $$(".view-panel").forEach((panel) => panel.classList.remove("active"));
  $$(".menu-button").forEach((button) => button.classList.remove("active"));

  $(`#${viewId}`).classList.add("active");
  $(`[data-view="${viewId}"]`).classList.add("active");
}

function switchTimerType(nextType) {
  pauseTimer();
  timerType = nextType;

  $$(".tab-button").forEach((button) => button.classList.remove("active"));
  $(`[data-timer-tab="${nextType}"]`).classList.add("active");

  if (nextType === "normal") {
    timerMode = "normal";
    $("#timerModeBadge").textContent = "일반";
    $("#normalTimerOptions").classList.remove("hidden");
    $("#pomodoroInfo").classList.add("hidden");
    setNormalTimerFromInput();
  } else {
    timerMode = "focus";
    $("#timerModeBadge").textContent = "공부";
    $("#normalTimerOptions").classList.add("hidden");
    $("#pomodoroInfo").classList.remove("hidden");
    setTimer(25 * 60, "포모도로 공부 준비");
  }
}

function setTimer(seconds, statusText) {
  remainingTime = seconds;
  initialTime = seconds;
  $("#timerDisplay").textContent = formatTime(remainingTime);
  $("#timerStatus").textContent = statusText;
}

function setNormalTimerFromInput() {
  const minutes = Math.max(1, Number($("#customMinutes").value) || 30);
  setTimer(minutes * 60, "준비 완료");
}

function startTimer() {
  if (isRunning) return;

  isRunning = true;
  $("#timerStatus").textContent = timerType === "pomodoro" ? "포모도로 진행 중" : "타이머 진행 중";

  timerInterval = setInterval(() => {
    if (remainingTime <= 0) {
      completeTimer();
      return;
    }

    remainingTime -= 1;

    if (timerType === "pomodoro" && timerMode === "focus") {
      currentFocusSessionSeconds += 1;
    }

    $("#timerDisplay").textContent = formatTime(remainingTime);
  }, 1000);
}

function pauseTimer() {
  isRunning = false;
  clearInterval(timerInterval);
  timerInterval = null;
  if (remainingTime > 0) {
    $("#timerStatus").textContent = "일시정지됨";
  }
}

function resetTimer() {
  pauseTimer();
  currentFocusSessionSeconds = 0;
  remainingTime = initialTime;
  $("#timerDisplay").textContent = formatTime(remainingTime);
  $("#timerStatus").textContent = "초기화됨";
}

function completeTimer() {
  pauseTimer();
  remainingTime = 0;
  $("#timerDisplay").textContent = "00:00";

  if (timerType === "normal") {
    const studiedMinutes = Math.round(initialTime / 60);
    appData.timerStats.totalStudyMinutes += studiedMinutes;
    $("#timerStatus").textContent = "일반 타이머 완료!";
    alert("타이머가 완료되었습니다!");
    saveData();
    updateSummary();
    setNormalTimerFromInput();
    return;
  }

  if (timerMode === "focus") {
    appData.timerStats.pomodoroCount += 1;
    appData.timerStats.totalStudyMinutes += Math.round(currentFocusSessionSeconds / 60);
    currentFocusSessionSeconds = 0;

    const isLongBreak = appData.timerStats.pomodoroCount % 4 === 0;
    timerMode = isLongBreak ? "longBreak" : "shortBreak";
    $("#timerModeBadge").textContent = isLongBreak ? "긴 휴식" : "짧은 휴식";
    setTimer(isLongBreak ? 15 * 60 : 5 * 60, isLongBreak ? "긴 휴식 시간" : "짧은 휴식 시간");
    alert(isLongBreak ? "포모도로 4회 완료! 긴 휴식을 시작하세요." : "공부 완료! 짧은 휴식을 시작하세요.");
  } else {
    timerMode = "focus";
    $("#timerModeBadge").textContent = "공부";
    setTimer(25 * 60, "다음 포모도로 공부 준비");
    alert("휴식이 끝났습니다. 다시 공부를 시작해볼까요?");
  }

  saveData();
  updateSummary();
}

function addStudyNote() {
  const title = $("#studyTitle").value.trim();
  const topic = $("#studyTopic").value.trim();
  const content = $("#studyContent").value.trim();

  if (!title || !content) {
    alert("학습 노트 제목과 내용을 입력해주세요.");
    return;
  }

  appData.studyNotes.unshift({
    id: crypto.randomUUID(),
    title,
    topic,
    content,
    createdAt: new Date().toLocaleString("ko-KR")
  });

  $("#studyTitle").value = "";
  $("#studyTopic").value = "";
  $("#studyContent").value = "";

  saveData();
  renderAll();
}

function addCodeNote() {
  const title = $("#codeTitle").value.trim();
  const language = $("#codeLanguage").value;
  const content = $("#codeContent").value.trim();

  if (!title || !content) {
    alert("코드 제목과 내용을 입력해주세요.");
    return;
  }

  appData.codeNotes.unshift({
    id: crypto.randomUUID(),
    title,
    language,
    content,
    createdAt: new Date().toLocaleString("ko-KR")
  });

  $("#codeTitle").value = "";
  $("#codeContent").value = "";

  saveData();
  renderAll();
}

function addMarkdownNote() {
  const title = $("#markdownTitle").value.trim();
  const content = $("#markdownContent").value.trim();

  if (!title || !content) {
    alert("마크다운 제목과 내용을 입력해주세요.");
    return;
  }

  appData.markdownNotes.unshift({
    id: crypto.randomUUID(),
    title,
    content,
    createdAt: new Date().toLocaleString("ko-KR")
  });

  $("#markdownTitle").value = "";
  $("#markdownContent").value = "";
  updateMarkdownPreview();

  saveData();
  renderAll();
}

function addImage() {
  const title = $("#imageTitle").value.trim();
  const file = $("#imageFile").files[0];

  if (!title || !file) {
    alert("이미지 제목과 파일을 선택해주세요.");
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    appData.images.unshift({
      id: crypto.randomUUID(),
      title,
      src: reader.result,
      createdAt: new Date().toLocaleString("ko-KR")
    });

    $("#imageTitle").value = "";
    $("#imageFile").value = "";

    saveData();
    renderAll();
  };
  reader.readAsDataURL(file);
}

function deleteItem(type, id) {
  appData[type] = appData[type].filter((item) => item.id !== id);
  saveData();
  renderAll();
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    alert("클립보드에 복사되었습니다.");
  } catch (error) {
    alert("복사에 실패했습니다. 브라우저 권한을 확인해주세요.");
  }
}

function renderStudyNotes() {
  const list = $("#studyNotesList");

  if (!appData.studyNotes.length) {
    list.innerHTML = '<div class="empty-message">아직 저장된 학습 노트가 없습니다.</div>';
    return;
  }

  list.innerHTML = appData.studyNotes.map((note) => `
    <article class="note-card">
      <h3>${escapeHtml(note.title)}</h3>
      <div class="note-meta">${escapeHtml(note.topic || "주제 없음")} · ${escapeHtml(note.createdAt)}</div>
      <div class="note-body">${escapeHtml(note.content)}</div>
      <div class="item-actions">
        <button class="delete-button" data-delete-type="studyNotes" data-delete-id="${note.id}">삭제</button>
      </div>
    </article>
  `).join("");
}

function renderCodeNotes() {
  const list = $("#codeNotesList");

  if (!appData.codeNotes.length) {
    list.innerHTML = '<div class="empty-message">아직 저장된 코드 노트가 없습니다.</div>';
    return;
  }

  list.innerHTML = appData.codeNotes.map((note) => `
    <article class="note-card">
      <h3>${escapeHtml(note.title)}</h3>
      <div class="note-meta">${escapeHtml(note.language)} · ${escapeHtml(note.createdAt)}</div>
      <div class="note-body"><pre><code>${escapeHtml(note.content)}</code></pre></div>
      <div class="item-actions">
        <button data-copy-code="${note.id}">복사</button>
        <button class="delete-button" data-delete-type="codeNotes" data-delete-id="${note.id}">삭제</button>
      </div>
    </article>
  `).join("");
}

function renderMarkdownNotes() {
  const list = $("#markdownNotesList");

  if (!appData.markdownNotes.length) {
    list.innerHTML = '<div class="empty-message">아직 저장된 마크다운 노트가 없습니다.</div>';
    return;
  }

  list.innerHTML = appData.markdownNotes.map((note) => `
    <article class="note-card">
      <h3>${escapeHtml(note.title)}</h3>
      <div class="note-meta">${escapeHtml(note.createdAt)}</div>
      <div class="note-body">${convertMarkdown(note.content)}</div>
      <div class="item-actions">
        <button class="delete-button" data-delete-type="markdownNotes" data-delete-id="${note.id}">삭제</button>
      </div>
    </article>
  `).join("");
}

function renderGallery() {
  const list = $("#galleryList");

  if (!appData.images.length) {
    list.innerHTML = '<div class="empty-message">아직 첨부된 이미지가 없습니다.</div>';
    return;
  }

  list.innerHTML = appData.images.map((image) => `
    <article class="gallery-card">
      <img src="${image.src}" alt="${escapeHtml(image.title)}" />
      <h3>${escapeHtml(image.title)}</h3>
      <div class="note-meta">${escapeHtml(image.createdAt)}</div>
      <div class="item-actions">
        <button class="delete-button" data-delete-type="images" data-delete-id="${image.id}">삭제</button>
      </div>
    </article>
  `).join("");
}

function updateMarkdownPreview() {
  $("#markdownPreview").innerHTML = convertMarkdown($("#markdownContent").value);
}

function updateSummary() {
  $("#totalStudyMinutes").textContent = `${appData.timerStats.totalStudyMinutes}분`;
  $("#pomodoroCount").textContent = `${appData.timerStats.pomodoroCount}회`;
  $("#studyNoteCount").textContent = `${appData.studyNotes.length}개`;
  $("#codeNoteCount").textContent = `${appData.codeNotes.length}개`;
  $("#markdownNoteCount").textContent = `${appData.markdownNotes.length}개`;
  $("#imageCount").textContent = `${appData.images.length}개`;
}

function renderAll() {
  renderStudyNotes();
  renderCodeNotes();
  renderMarkdownNotes();
  renderGallery();
  updateSummary();
}

function clearAllData() {
  const confirmed = confirm("정말 모든 저장 데이터를 삭제할까요?");
  if (!confirmed) return;

  appData = structuredClone(defaultData);
  saveData();
  renderAll();
  switchTimerType("normal");
}

function bindEvents() {
  $$(".menu-button").forEach((button) => {
    button.addEventListener("click", () => switchView(button.dataset.view));
  });

  $$(".tab-button").forEach((button) => {
    button.addEventListener("click", () => switchTimerType(button.dataset.timerTab));
  });

  $$(".quick-times button").forEach((button) => {
    button.addEventListener("click", () => {
      $("#customMinutes").value = button.dataset.minutes;
      setNormalTimerFromInput();
    });
  });

  $("#customMinutes").addEventListener("change", () => {
    if (timerType === "normal") setNormalTimerFromInput();
  });

  $("#startTimer").addEventListener("click", startTimer);
  $("#pauseTimer").addEventListener("click", pauseTimer);
  $("#resetTimer").addEventListener("click", resetTimer);

  $("#saveStudyNote").addEventListener("click", addStudyNote);
  $("#saveCodeNote").addEventListener("click", addCodeNote);
  $("#saveMarkdownNote").addEventListener("click", addMarkdownNote);
  $("#saveImage").addEventListener("click", addImage);
  $("#clearAllData").addEventListener("click", clearAllData);

  $("#markdownContent").addEventListener("input", updateMarkdownPreview);

  document.body.addEventListener("click", (event) => {
    const deleteButton = event.target.closest("[data-delete-type]");
    if (deleteButton) {
      deleteItem(deleteButton.dataset.deleteType, deleteButton.dataset.deleteId);
      return;
    }

    const copyButton = event.target.closest("[data-copy-code]");
    if (copyButton) {
      const note = appData.codeNotes.find((item) => item.id === copyButton.dataset.copyCode);
      if (note) copyText(note.content);
    }
  });
}

function init() {
  updateTodayDate();
  bindEvents();
  setNormalTimerFromInput();
  updateMarkdownPreview();
  renderAll();
}

init();
