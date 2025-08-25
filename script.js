const fileInput = document.getElementById("fileInput");
const uploadArea = document.getElementById("uploadArea");
const fileInfo = document.getElementById("fileInfo");
const fileNameEl = document.getElementById("fileName");
const fileSizeEl = document.getElementById("fileSize");
const removeFileBtn = document.getElementById("removeFile");
const summarizeBtn = document.getElementById("summarizeBtn");
const statusMessage = document.getElementById("statusMessage");
const resultsSection = document.getElementById("resultsSection");
const summaryContent = document.getElementById("summaryContent");
const copyBtn = document.getElementById("copyBtn");
const downloadBtn = document.getElementById("downloadBtn");

// Options
const summaryLengthSelect = document.getElementById("summaryLengthSelect");
const keepOrderCheckbox = document.getElementById("keepOrder");
const cleanOcrCheckbox = document.getElementById("cleanOcr");

// Stats placeholders
const pagesCountEl = document.getElementById("pagesCount");
const wordsCountEl = document.getElementById("wordsCount");
const readTimeEl = document.getElementById("readTime");

let extractedText = "";

// === Drag & drop ===
uploadArea.addEventListener("click", () => fileInput.click());

uploadArea.addEventListener("dragover", (e) => {
  e.preventDefault();
  uploadArea.classList.add("dragover");
});
uploadArea.addEventListener("dragleave", () => {
  uploadArea.classList.remove("dragover");
});
uploadArea.addEventListener("drop", (e) => {
  e.preventDefault();
  uploadArea.classList.remove("dragover");
  if (e.dataTransfer.files.length) {
    handleFile(e.dataTransfer.files[0]);
  }
});

fileInput.addEventListener("change", () => {
  if (fileInput.files.length) handleFile(fileInput.files[0]);
});

removeFileBtn.addEventListener("click", () => {
  extractedText = "";
  fileInput.value = "";
  fileInfo.style.display = "none";
  summarizeBtn.disabled = true;
  resultsSection.style.display = "none";
  statusMessage.style.display = "none";
});

// === File handler ===
function handleFile(file) {
  fileNameEl.textContent = file.name;
  fileSizeEl.textContent = formatBytes(file.size);
  fileInfo.style.display = "block";
  summarizeBtn.disabled = false;

  const reader = new FileReader();
  const ext = file.name.split(".").pop().toLowerCase();

  if (ext === "pdf") {
    reader.onload = async function () {
      extractedText = await extractPdfText(reader.result);
      updateStats(extractedText);
    };
    reader.readAsArrayBuffer(file);
  } else if (ext === "docx") {
    reader.onload = async function () {
      const arrayBuffer = reader.result;
      const result = await window.mammoth.extractRawText({ arrayBuffer });
      extractedText = result.value;
      updateStats(extractedText);
    };
    reader.readAsArrayBuffer(file);
  } else {
    alert("Unsupported file format. Please upload PDF or DOCX.");
  }
}

// === PDF extraction ===
async function extractPdfText(data) {
  const pdf = await pdfjsLib.getDocument({ data }).promise;
  let text = "";
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const strings = content.items.map((item) => item.str);
    text += strings.join(" ") + "\n";
  }
  return text;
}

// === Summarization ===
summarizeBtn.addEventListener("click", () => {
  if (!extractedText.trim()) {
    showStatus("No text extracted from file.", true);
    return;
  }
  showStatus("Processing document...", false);

  setTimeout(() => {
    let text = extractedText;

    if (cleanOcrCheckbox.checked) {
      text = text.replace(/[^a-zA-Z0-9\s\.,!?]/g, " "); // remove weird OCR chars
    }

    const summaryLength = summaryLengthSelect.value;
    const summary = generateSummary(text, summaryLength);

    summaryContent.textContent = summary;
    resultsSection.style.display = "block";
    showStatus("Summary ready ✅", false);
  }, 200);
});

// Extractive summarization by word frequency
function generateSummary(text, lengthType) {
  const sentences = text.match(/[^\.!\?]+[\.!\?]+/g) || [text];
  const wordFreq = {};

  const words = text.toLowerCase().match(/\w+/g) || [];
  words.forEach((w) => (wordFreq[w] = (wordFreq[w] || 0) + 1));

  const scoredSentences = sentences.map((s) => {
    const sWords = s.toLowerCase().match(/\w+/g) || [];
    const score = sWords.reduce((sum, w) => sum + (wordFreq[w] || 0), 0);
    return { sentence: s.trim(), score };
  });

  scoredSentences.sort((a, b) => b.score - a.score);

  let take = 3;
  if (lengthType === "medium") take = 5;
  if (lengthType === "long") take = 8;

  let selected = scoredSentences.slice(0, take);

  if (keepOrderCheckbox.checked) {
    const selectedSet = new Set(selected.map((s) => s.sentence));
    selected = sentences
      .filter((s) => selectedSet.has(s.trim()))
      .map((s) => ({ sentence: s.trim() }));
  }

  return selected.map((s) => s.sentence).join(" ");
}

// === Stats ===
function updateStats(text) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  wordsCountEl.textContent = words.length;
  pagesCountEl.textContent = Math.max(1, Math.round(words.length / 300)); // ~300 words/page
  readTimeEl.textContent = Math.ceil(words.length / 200) + " min"; // 200 wpm
}

// === Actions ===
copyBtn.addEventListener("click", () => {
  navigator.clipboard.writeText(summaryContent.textContent);
  showStatus("Copied summary to clipboard 📋", false);
});

downloadBtn.addEventListener("click", () => {
  const blob = new Blob([summaryContent.textContent], { type: "text/plain" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "summary.txt";
  link.click();
});

// === Helpers ===
function formatBytes(bytes) {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

function showStatus(msg, isError = false) {
  statusMessage.textContent = msg;
  statusMessage.style.display = "block";
  statusMessage.style.color = isError ? "red" : "inherit";
}