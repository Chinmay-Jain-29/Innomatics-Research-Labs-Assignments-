const state = {
  samples: null,
  activeMode: "upload",
  uploadedFile: null,
  extractedFileText: "",
  currentResult: null,
  history: [],
};

const els = {
  introOverlay: document.getElementById("introOverlay"),
  skipIntroBtn: document.getElementById("skipIntroBtn"),
  heroStartBtn: document.getElementById("heroStartBtn"),
  heroDemoBtn: document.getElementById("heroDemoBtn"),
  screenerWorkspace: document.getElementById("screenerWorkspace"),

  modelSelect: document.getElementById("modelSelect"),
  groqStatus: document.getElementById("groqStatus"),
  langsmithStatus: document.getElementById("langsmithStatus"),
  debugDemoBtn: document.getElementById("debugDemoBtn"),
  alertBanner: document.getElementById("alertBanner"),

  jdTextarea: document.getElementById("jdTextarea"),
  jdStats: document.getElementById("jdStats"),
  jdFileInput: document.getElementById("jdFileInput"),
  jdFileBadge: document.getElementById("jdFileBadge"),
  loadSampleJdBtn: document.getElementById("loadSampleJdBtn"),

  tabUpload: document.getElementById("tabUpload"),
  tabPaste: document.getElementById("tabPaste"),
  uploadPanel: document.getElementById("uploadPanel"),
  pastePanel: document.getElementById("pastePanel"),
  dropZone: document.getElementById("dropZone"),
  resumeFileInput: document.getElementById("resumeFileInput"),
  uploadedFileInfo: document.getElementById("uploadedFileInfo"),
  uploadedFileName: document.getElementById("uploadedFileName"),
  uploadedFileStats: document.getElementById("uploadedFileStats"),
  clearFileBtn: document.getElementById("clearFileBtn"),
  previewToggleWrap: document.getElementById("previewToggleWrap"),
  togglePreviewBtn: document.getElementById("togglePreviewBtn"),
  extractedPreviewText: document.getElementById("extractedPreviewText"),

  resumeTextarea: document.getElementById("resumeTextarea"),
  candidateLabelInput: document.getElementById("candidateLabelInput"),
  resumeStats: document.getElementById("resumeStats"),

  screenBtn: document.getElementById("screenBtn"),
  liveStatusText: document.getElementById("liveStatusText"),
  steps: Array.from(document.querySelectorAll(".step")),

  resultsSection: document.getElementById("resultsSection"),
  reportSubtitle: document.getElementById("reportSubtitle"),
  copyReportBtn: document.getElementById("copyReportBtn"),
  downloadJsonBtn: document.getElementById("downloadJsonBtn"),
  scoreRingArc: document.getElementById("scoreRingArc"),
  scoreValue: document.getElementById("scoreValue"),
  verdictBadge: document.getElementById("verdictBadge"),
  matchPctValue: document.getElementById("matchPctValue"),
  matchPctBar: document.getElementById("matchPctBar"),
  experienceValue: document.getElementById("experienceValue"),
  skillRatioValue: document.getElementById("skillRatioValue"),
  modelUsedValue: document.getElementById("modelUsedValue"),
  durationValue: document.getElementById("durationValue"),
  explanationText: document.getElementById("explanationText"),
  matchedCount: document.getElementById("matchedCount"),
  missingCount: document.getElementById("missingCount"),
  matchedSkillsList: document.getElementById("matchedSkillsList"),
  missingSkillsList: document.getElementById("missingSkillsList"),
  extractedSkillsCount: document.getElementById("extractedSkillsCount"),
  extractedToolsCount: document.getElementById("extractedToolsCount"),
  extractedSkillsList: document.getElementById("extractedSkillsList"),
  extractedToolsList: document.getElementById("extractedToolsList"),
  rawJsonOutput: document.getElementById("rawJsonOutput"),

  historySection: document.getElementById("historySection"),
  historyTableBody: document.getElementById("historyTableBody"),
  clearHistoryBtn: document.getElementById("clearHistoryBtn"),
};

function showAlert(message, type = "error") {
  els.alertBanner.textContent = message;
  els.alertBanner.className = `alert alert-${type}`;
  els.alertBanner.classList.remove("hidden");
}

function hideAlert() {
  els.alertBanner.classList.add("hidden");
}

function countWords(text) {
  const trimmed = (text || "").trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function updateStats() {
  const jdText = els.jdTextarea.value || "";
  els.jdStats.textContent = `${countWords(jdText)} words · ${jdText.length} chars`;

  const resumeText =
    state.activeMode === "upload" ? state.extractedFileText : els.resumeTextarea.value || "";
  els.resumeStats.textContent = `${countWords(resumeText)} words · ${resumeText.length} chars`;
}

function setActiveTab(mode) {
  state.activeMode = mode;
  const isUpload = mode === "upload";
  els.tabUpload.classList.toggle("active", isUpload);
  els.tabPaste.classList.toggle("active", !isUpload);
  els.tabUpload.setAttribute("aria-selected", String(isUpload));
  els.tabPaste.setAttribute("aria-selected", String(!isUpload));
  els.uploadPanel.classList.toggle("hidden", !isUpload);
  els.pastePanel.classList.toggle("hidden", isUpload);
  updateStats();
}

function resetStepper() {
  els.steps.forEach((step) => step.classList.remove("active", "done"));
}

function setStepState(activeKey) {
  const order = ["extracting", "matching", "scoring", "explaining"];
  const idx = order.indexOf(activeKey);
  els.steps.forEach((step, i) => {
    step.classList.remove("active", "done");
    if (activeKey === "complete" || i < idx) {
      step.classList.add("done");
    } else if (i === idx) {
      step.classList.add("active");
    }
  });
}

async function handleResumeFile(file) {
  if (!file) return;
  hideAlert();
  const formData = new FormData();
  formData.append("file", file);

  els.liveStatusText.textContent = `Reading ${file.name}...`;
  try {
    const resp = await fetch("/api/extract-preview", { method: "POST", body: formData });
    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data.detail || "Could not parse uploaded resume.");
    }
    state.uploadedFile = file;
    state.extractedFileText = data.text;
    els.uploadedFileName.textContent = data.filename;
    els.uploadedFileStats.textContent = ` (${data.words} words)`;
    els.uploadedFileInfo.classList.remove("hidden");
    els.previewToggleWrap.classList.remove("hidden");
    els.extractedPreviewText.textContent = data.text;
    if (!els.candidateLabelInput.value.trim()) {
      els.candidateLabelInput.value = file.name.replace(/\.[^.]+$/, "");
    }
    els.liveStatusText.textContent = "Resume parsed and ready";
    updateStats();
  } catch (err) {
    clearUploadedFile();
    showAlert(err.message, "error");
    els.liveStatusText.textContent = "File read failed";
  }
}

function clearUploadedFile() {
  state.uploadedFile = null;
  state.extractedFileText = "";
  els.resumeFileInput.value = "";
  els.uploadedFileInfo.classList.add("hidden");
  els.previewToggleWrap.classList.add("hidden");
  els.extractedPreviewText.classList.add("hidden");
  els.extractedPreviewText.textContent = "";
  els.togglePreviewBtn.textContent = "Show extracted resume text";
  updateStats();
}

async function handleJdFile(file) {
  if (!file) return;
  hideAlert();
  const formData = new FormData();
  formData.append("file", file);
  try {
    const resp = await fetch("/api/extract-preview", { method: "POST", body: formData });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.detail || "Could not parse JD file.");
    els.jdTextarea.value = data.text;
    els.jdFileBadge.textContent = `Loaded: ${data.filename}`;
    els.jdFileBadge.classList.remove("hidden");
    updateStats();
  } catch (err) {
    showAlert(err.message, "error");
  }
}

function renderChips(container, items, chipClass, emptyText) {
  container.innerHTML = "";
  if (!items || items.length === 0) {
    const span = document.createElement("span");
    span.className = "meta-text";
    span.textContent = emptyText;
    container.appendChild(span);
    return;
  }
  items.forEach((item) => {
    const chip = document.createElement("span");
    chip.className = `chip ${chipClass}`;
    chip.textContent = item;
    container.appendChild(chip);
  });
}

function verdictStyle(score) {
  if (score >= 75) return { cls: "verdict-strong", color: "#059669" };
  if (score >= 45) return { cls: "verdict-moderate", color: "#d97706" };
  return { cls: "verdict-low", color: "#dc2626" };
}

function renderResult(result) {
  state.currentResult = result;
  els.resultsSection.classList.remove("hidden");

  const score = Number(result.score || 0);
  const matchPct = Number(result.matching?.match_percentage || 0);
  const matched = result.matching?.matched_skills || [];
  const missing = result.matching?.missing_skills || [];
  const extractedSkills = result.extraction?.skills || [];
  const extractedTools = result.extraction?.tools || [];
  const style = verdictStyle(score);

  els.reportSubtitle.textContent = `Candidate: ${result.candidate} · Source: ${result.filename}`;
  els.scoreValue.textContent = String(score);

  const circumference = 2 * Math.PI * 50;
  els.scoreRingArc.style.strokeDashoffset = String(circumference * (1 - score / 100));
  els.scoreRingArc.style.stroke = style.color;

  els.verdictBadge.textContent = result.verdict;
  els.verdictBadge.className = `verdict-badge ${style.cls}`;

  els.matchPctValue.textContent = `${matchPct}%`;
  els.matchPctBar.style.width = `${matchPct}%`;
  els.matchPctBar.style.background = style.color;

  els.experienceValue.textContent = result.extraction?.experience || "Not specified";
  els.skillRatioValue.textContent = `${matched.length} matched / ${missing.length} missing`;
  els.modelUsedValue.textContent = result.model || "—";
  els.durationValue.textContent = result.meta?.duration_seconds ? `${result.meta.duration_seconds}s` : "—";
  els.explanationText.textContent = result.explanation || "No explanation generated.";

  els.matchedCount.textContent = String(matched.length);
  els.missingCount.textContent = String(missing.length);
  els.extractedSkillsCount.textContent = String(extractedSkills.length);
  els.extractedToolsCount.textContent = String(extractedTools.length);

  renderChips(els.matchedSkillsList, matched, "chip-green", "No matched requirements detected.");
  renderChips(els.missingSkillsList, missing, "chip-red", "No missing requirements detected.");
  renderChips(els.extractedSkillsList, extractedSkills, "chip-indigo", "No explicit skills extracted.");
  renderChips(els.extractedToolsList, extractedTools, "chip-slate", "No tools extracted.");

  els.rawJsonOutput.textContent = JSON.stringify(result, null, 2);
}

function saveHistory(result) {
  state.history.unshift(result);
  try {
    sessionStorage.setItem("smartrecruit_history", JSON.stringify(state.history.slice(0, 20)));
  } catch (_) {}
  renderHistory();
}

function renderHistory() {
  if (state.history.length === 0) {
    els.historySection.classList.add("hidden");
    return;
  }
  els.historySection.classList.remove("hidden");
  const sorted = [...state.history].sort((a, b) => (b.score || 0) - (a.score || 0));
  els.historyTableBody.innerHTML = "";

  sorted.forEach((item, index) => {
    const tr = document.createElement("tr");
    const style = verdictStyle(item.score || 0);
    tr.innerHTML = `
      <td><strong>#${index + 1}</strong></td>
      <td><strong>${escapeHtml(item.candidate)}</strong><div class="meta-text">${escapeHtml(item.filename)}</div></td>
      <td>${escapeHtml(item.extraction?.experience || "—")}</td>
      <td>${item.matching?.match_percentage ?? 0}%</td>
      <td><strong>${item.score ?? 0}/100</strong></td>
      <td><span class="verdict-badge ${style.cls}">${escapeHtml(item.verdict || "")}</span></td>
      <td class="mono-text">${escapeHtml(item.model || "")}</td>
    `;
    tr.addEventListener("click", () => {
      renderResult(item);
      els.resultsSection.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    els.historyTableBody.appendChild(tr);
  });
}

function escapeHtml(text) {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function runScreening() {
  hideAlert();
  const jdText = els.jdTextarea.value.trim();
  if (!jdText) {
    showAlert("Please provide a Job Description before screening.", "error");
    return;
  }

  const formData = new FormData();
  formData.append("job_description", jdText);
  formData.append("model", els.modelSelect.value || "");

  const label = els.candidateLabelInput.value.trim();
  if (state.activeMode === "upload") {
    if (!state.uploadedFile && !state.extractedFileText) {
      showAlert("Please upload a resume file (.pdf, .docx, or .txt) or switch to Paste / Samples.", "error");
      return;
    }
    if (state.uploadedFile) {
      formData.append("resume_file", state.uploadedFile);
    } else {
      formData.append("resume_text", state.extractedFileText);
    }
    formData.append("candidate_label", label || state.uploadedFile?.name || "uploaded_resume");
  } else {
    const pasted = els.resumeTextarea.value.trim();
    if (!pasted) {
      showAlert("Please paste resume text or load one of the quick samples.", "error");
      return;
    }
    formData.append("resume_text", pasted);
    formData.append("candidate_label", label || "pasted_resume");
  }

  els.screenBtn.disabled = true;
  els.screenBtn.textContent = "Screening...";
  resetStepper();
  setStepState("extracting");
  els.liveStatusText.textContent = "Starting pipeline...";

  try {
    const resp = await fetch("/api/screen-stream", { method: "POST", body: formData });
    if (!resp.ok) {
      const errJson = await resp.json().catch(() => ({}));
      throw new Error(errJson.detail || `Server returned ${resp.status}`);
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (!line.trim()) continue;
        const evt = JSON.parse(line);
        els.liveStatusText.textContent = evt.message || "";

        if (["extracting", "matching", "scoring", "explaining", "complete"].includes(evt.event)) {
          setStepState(evt.event);
        }
        if (evt.event === "error") {
          throw new Error(evt.message || "Screening pipeline failed.");
        }
        if (evt.event === "complete" && evt.data) {
          renderResult(evt.data);
          saveHistory(evt.data);
          els.resultsSection.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }
    }
  } catch (err) {
    showAlert(err.message || "An unexpected error occurred.", "error");
    els.liveStatusText.textContent = "Screening failed";
  } finally {
    els.screenBtn.disabled = false;
    els.screenBtn.textContent = "Screen Resume";
  }
}

async function init() {
  try {
    const cached = sessionStorage.getItem("smartrecruit_history");
    if (cached) {
      state.history = JSON.parse(cached);
      renderHistory();
    }
  } catch (_) {}

  try {
    const [healthResp, samplesResp] = await Promise.all([
      fetch("/api/health"),
      fetch("/api/samples"),
    ]);
    const health = await healthResp.json();
    const samples = await samplesResp.json();
    state.samples = samples;

    els.modelSelect.innerHTML = "";
    (health.models || [health.default_model]).forEach((m) => {
      const opt = document.createElement("option");
      opt.value = m;
      opt.textContent = m;
      if (m === health.default_model) opt.selected = true;
      els.modelSelect.appendChild(opt);
    });

    if (health.groq_configured) {
      els.groqStatus.textContent = "Groq Ready";
      els.groqStatus.className = "status-pill status-ok";
    } else {
      els.groqStatus.textContent = "GROQ_API_KEY Missing";
      els.groqStatus.className = "status-pill status-warn";
      showAlert("GROQ_API_KEY is missing in .env. Add it and restart the server to run evaluations.", "error");
    }

    if (health.langsmith?.enabled) {
      els.langsmithStatus.textContent = `LangSmith: ${health.langsmith.project}`;
      els.langsmithStatus.className = "status-pill status-ok";
    } else {
      els.langsmithStatus.textContent = "LangSmith Off";
      els.langsmithStatus.className = "status-pill status-neutral";
    }

    if (samples.job_description && !els.jdTextarea.value.trim()) {
      els.jdTextarea.value = samples.job_description;
      updateStats();
    }
  } catch (err) {
    showAlert(`Could not connect to backend: ${err.message}`, "error");
  }
}

// Event Wiring
els.tabUpload.addEventListener("click", () => setActiveTab("upload"));
els.tabPaste.addEventListener("click", () => setActiveTab("paste"));

els.jdTextarea.addEventListener("input", updateStats);
els.resumeTextarea.addEventListener("input", updateStats);

els.loadSampleJdBtn.addEventListener("click", () => {
  if (state.samples?.job_description) {
    els.jdTextarea.value = state.samples.job_description;
    els.jdFileBadge.classList.add("hidden");
    updateStats();
  }
});

els.jdFileInput.addEventListener("change", (e) => handleJdFile(e.target.files?.[0]));

els.dropZone.addEventListener("click", () => els.resumeFileInput.click());
els.dropZone.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    els.resumeFileInput.click();
  }
});
els.dropZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  els.dropZone.classList.add("drag-over");
});
els.dropZone.addEventListener("dragleave", () => els.dropZone.classList.remove("drag-over"));
els.dropZone.addEventListener("drop", (e) => {
  e.preventDefault();
  els.dropZone.classList.remove("drag-over");
  handleResumeFile(e.dataTransfer?.files?.[0]);
});

els.resumeFileInput.addEventListener("change", (e) => handleResumeFile(e.target.files?.[0]));
els.clearFileBtn.addEventListener("click", clearUploadedFile);

els.togglePreviewBtn.addEventListener("click", () => {
  const hidden = els.extractedPreviewText.classList.toggle("hidden");
  els.togglePreviewBtn.textContent = hidden ? "Show extracted resume text" : "Hide extracted resume text";
});

document.querySelectorAll(".sample-resume-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const key = btn.dataset.sample;
    const sample = state.samples?.resumes?.[key];
    if (!sample) return;
    els.resumeTextarea.value = sample.text;
    els.candidateLabelInput.value = key;
    updateStats();
  });
});

els.screenBtn.addEventListener("click", runScreening);

els.copyReportBtn.addEventListener("click", async () => {
  if (!state.currentResult) return;
  const r = state.currentResult;
  const text = [
    `Candidate: ${r.candidate} (${r.filename})`,
    `Fit Score: ${r.score}/100 (${r.verdict})`,
    `Skill Match: ${r.matching.match_percentage}%`,
    `Experience: ${r.extraction.experience}`,
    `Matched: ${r.matching.matched_skills.join(", ") || "None"}`,
    `Missing: ${r.matching.missing_skills.join(", ") || "None"}`,
    `Explanation: ${r.explanation}`,
  ].join("\n");
  await navigator.clipboard.writeText(text);
  els.copyReportBtn.textContent = "Copied!";
  setTimeout(() => {
    els.copyReportBtn.textContent = "Copy Summary";
  }, 1500);
});

els.downloadJsonBtn.addEventListener("click", () => {
  if (!state.currentResult) return;
  const blob = new Blob([JSON.stringify(state.currentResult, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${(state.currentResult.candidate || "screening").replace(/\s+/g, "_")}_report.json`;
  a.click();
  URL.revokeObjectURL(url);
});

els.clearHistoryBtn.addEventListener("click", () => {
  state.history = [];
  sessionStorage.removeItem("smartrecruit_history");
  renderHistory();
});

els.debugDemoBtn.addEventListener("click", async () => {
  hideAlert();
  els.debugDemoBtn.disabled = true;
  els.debugDemoBtn.textContent = "Running...";
  try {
    const formData = new FormData();
    formData.append("model", els.modelSelect.value || "");
    const resp = await fetch("/api/debug-demo", { method: "POST", body: formData });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.detail || "Debug demo failed");
    showAlert(`${data.message}${data.error ? ` — ${data.error}` : ""}`, "info");
  } catch (err) {
    showAlert(err.message, "error");
  } finally {
    els.debugDemoBtn.disabled = false;
    els.debugDemoBtn.textContent = "Debug Demo";
  }
});

init();

function dismissIntro() {
  if (!els.introOverlay || els.introOverlay.classList.contains("intro-exit")) return;
  els.introOverlay.classList.add("intro-exit");
  document.body.classList.remove("intro-active");
  revealAboveFold();
}

function revealAboveFold() {
  document.querySelectorAll(".hero-section .reveal").forEach((node) => {
    node.classList.add("is-visible");
  });
}

function setupIntroAndAnimations() {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reducedMotion) {
    dismissIntro();
  } else {
    const timer = setTimeout(dismissIntro, 1450);
    els.skipIntroBtn?.addEventListener("click", () => {
      clearTimeout(timer);
      dismissIntro();
    });
    window.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "Escape") {
          clearTimeout(timer);
          dismissIntro();
        }
      },
      { once: true }
    );
  }

  const reveals = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    reveals.forEach((el) => observer.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add("is-visible"));
  }

  els.heroStartBtn?.addEventListener("click", () => {
    els.screenerWorkspace?.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  els.heroDemoBtn?.addEventListener("click", () => {
    if (state.samples?.job_description) {
      els.jdTextarea.value = state.samples.job_description;
    }
    const strong = state.samples?.resumes?.strong;
    if (strong) {
      setActiveTab("paste");
      els.resumeTextarea.value = strong.text;
      els.candidateLabelInput.value = "strong_sample";
      updateStats();
    }
    els.screenerWorkspace?.scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(() => runScreening(), 350);
  });
}

setupIntroAndAnimations();

