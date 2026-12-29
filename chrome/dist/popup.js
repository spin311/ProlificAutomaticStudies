"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
const REVIEW_PROMPT_KEY = "reviewPrompt";
const REVIEW_PROMPT_ANSWERED_AT_KEY = "reviewPromptAnsweredAt";
const REVIEW_PROMPT_MIN_STUDIES = 10;
const SPONSOR_PROMPT_KEY = "sponsorPrompt";
const SPONSOR_PROMPT_MIN_STUDIES = 100;
const SPONSOR_PROMPT_DELAY_MS = 7 * 24 * 60 * 60 * 1000;
const SPONSOR_MILESTONE_URL = "https://svitspindler.com/donate?src=ProlificAutomaticStudies-milestone";
// Each store gives its copy its own id. An unknown id (an unpacked dev build) gets no
// prompt, so it never points at the wrong store.
const CHROME_STORE_EXTENSION_ID = "mlicfddkgjkeajfgkihplfbgpmbonbao";
const EDGE_STORE_EXTENSION_ID = "ooigkckclbaemaokafhafhgniacdbkig";
const OPERA_STORE_EXTENSION_ID = "baffenenlhdgjibcfhnhlilhopahdmmo";
const REVIEW_URLS = new Map([
    [CHROME_STORE_EXTENSION_ID, `https://chromewebstore.google.com/detail/prolific-studies-notifier/${CHROME_STORE_EXTENSION_ID}/reviews`],
    [EDGE_STORE_EXTENSION_ID, `https://microsoftedge.microsoft.com/addons/detail/${EDGE_STORE_EXTENSION_ID}`],
    [OPERA_STORE_EXTENSION_ID, `https://addons.opera.com/extensions/details/app_id/${OPERA_STORE_EXTENSION_ID}`],
]);
function getReviewUrl(extensionId) {
    var _a;
    return (_a = REVIEW_URLS.get(extensionId)) !== null && _a !== void 0 ? _a : null;
}
// Ask once: any stored answer ('rated' or 'dismissed') hides the card for good.
function shouldShowReviewPrompt(notifiedCount, answer, reviewUrl) {
    if (reviewUrl === null || answer === "rated" || answer === "dismissed")
        return false;
    return typeof notifiedCount === "number" && notifiedCount >= REVIEW_PROMPT_MIN_STUDIES;
}
// The sponsor ask comes after the review ask is settled: either there is no review
// card for this build, or it was answered at least a week ago.
function shouldShowSponsorPrompt(state) {
    const { notifiedCount, reviewUrl, reviewAnswer, reviewAnsweredAt, sponsorAnswer, now } = state;
    if (sponsorAnswer === "clicked" || sponsorAnswer === "dismissed")
        return false;
    if (typeof notifiedCount !== "number" || notifiedCount < SPONSOR_PROMPT_MIN_STUDIES)
        return false;
    if (reviewUrl === null)
        return true;
    const isReviewAnswered = reviewAnswer === "rated" || reviewAnswer === "dismissed";
    return isReviewAnswered && typeof reviewAnsweredAt === "number" && now - reviewAnsweredAt >= SPONSOR_PROMPT_DELAY_MS;
}
// At most one card, so the popup never asks twice at once.
function getDuePrompt(state) {
    if (shouldShowReviewPrompt(state.notifiedCount, state.reviewAnswer, state.reviewUrl))
        return "review";
    return shouldShowSponsorPrompt(state) ? "sponsor" : null;
}
function setupPrompts(notifiedCount) {
    return __awaiter(this, void 0, void 0, function* () {
        // The prompts are optional: a failing storage read must not stop the rest of the popup.
        try {
            yield showDuePrompt(notifiedCount);
        }
        catch (error) {
            console.error("Could not set up the review and sponsor prompts", error);
        }
    });
}
function showDuePrompt(notifiedCount) {
    return __awaiter(this, void 0, void 0, function* () {
        const reviewUrl = getReviewUrl(chrome.runtime.id);
        const stored = yield chrome.storage.sync.get([REVIEW_PROMPT_KEY, REVIEW_PROMPT_ANSWERED_AT_KEY, SPONSOR_PROMPT_KEY]);
        // Decided once, at popup load, so answering one card never brings up the other.
        const due = getDuePrompt({
            notifiedCount,
            reviewUrl,
            reviewAnswer: stored[REVIEW_PROMPT_KEY],
            reviewAnsweredAt: stored[REVIEW_PROMPT_ANSWERED_AT_KEY],
            sponsorAnswer: stored[SPONSOR_PROMPT_KEY],
            now: Date.now(),
        });
        if (due === "review" && reviewUrl !== null) {
            const answerReview = (value) => chrome.storage.sync.set({ [REVIEW_PROMPT_KEY]: value, [REVIEW_PROMPT_ANSWERED_AT_KEY]: Date.now() });
            showPromptCard("review", notifiedCount, () => __awaiter(this, void 0, void 0, function* () {
                // Store the answer first: the popup can close as soon as the tab opens.
                yield answerReview("rated");
                yield chrome.tabs.create({ url: reviewUrl, active: true });
            }), () => answerReview("dismissed"));
        }
        else if (due === "sponsor") {
            showPromptCard("sponsor", notifiedCount, () => __awaiter(this, void 0, void 0, function* () {
                yield chrome.storage.sync.set({ [SPONSOR_PROMPT_KEY]: "clicked" });
                yield chrome.tabs.create({ url: SPONSOR_MILESTONE_URL, active: true });
            }), () => chrome.storage.sync.set({ [SPONSOR_PROMPT_KEY]: "dismissed" }));
        }
    });
}
// Shows one prompt card (element ids are "<name>Prompt", "<name>Start" or "reviewRate", ...)
// and hides the header Sponsor button meanwhile: one ask at a time.
function showPromptCard(name, notifiedCount, onPrimary, onDismiss) {
    const card = document.getElementById(`${name}Prompt`);
    const primary = document.getElementById(name === "review" ? "reviewRate" : "sponsorStart");
    const dismiss = document.getElementById(name === "review" ? "reviewDismiss" : "sponsorDismiss");
    if (!card || !primary || !dismiss)
        return;
    const countElement = document.getElementById(`${name}PromptCount`);
    if (countElement)
        countElement.textContent = String(notifiedCount);
    const sponsorButton = document.getElementById("sponsorButton");
    card.hidden = false;
    if (sponsorButton)
        sponsorButton.hidden = true;
    const close = () => {
        card.hidden = true;
        if (sponsorButton)
            sponsorButton.hidden = false;
    };
    primary.addEventListener("click", () => __awaiter(this, void 0, void 0, function* () {
        close();
        yield onPrimary();
    }));
    dismiss.addEventListener("click", () => __awaiter(this, void 0, void 0, function* () {
        close();
        yield onDismiss();
    }));
}
const OPENED_STUDY_IDS = "openedStudyIds";
// Weeks of studies; the oldest drop off first.
const OPENED_STUDY_IDS_LIMIT = 1000;
const MIDDLE_BUTTON = 1;
let openedStudyIds = [];
// Studies reserved, started or submitted on Prolific itself; takenStudies.js keeps them.
const TAKEN_STUDY_IDS = "takenStudyIds";
function addOpenedStudyId(ids, id) {
    return [...ids.filter((openedId) => openedId !== id), id].slice(-OPENED_STUDY_IDS_LIMIT);
}
// A redraw's storage read can predate a study opened while it was pending, so it adds
// to what this page already knows instead of replacing it. Nothing else removes ids.
function mergeOpenedStudyIds(stored, known) {
    const storedIds = new Set(stored);
    return [...stored, ...known.filter((id) => !storedIds.has(id))].slice(-OPENED_STUDY_IDS_LIMIT);
}
// Starts the storage writes before anything else: a left click opens a tab, and the
// popup can close as soon as it does.
function markStudyOpened(id, row) {
    openedStudyIds = addOpenedStudyId(openedStudyIds, id);
    const saved = chrome.storage.local.set({ [OPENED_STUDY_IDS]: openedStudyIds });
    flushStudiesScrollSave();
    row.classList.add("is-opened");
    return saved;
}
// Saved ("bookmarked") studies are full copies under their own key, so trimming or
// clearing the history never removes them.
const BOOKMARKED_STUDIES = "bookmarkedStudies";
const STUDIES_VIEW = "studiesView";
// List: one compact row per study, so several fit in the 600 px popup. Cards: the
// pre-4.2.0 look, with the full title and one labelled line per detail.
const STUDIES_LAYOUT = "studiesLayout";
function toggleBookmark(bookmarks, study) {
    const isSaved = bookmarks.some((saved) => saved.id === study.id);
    return isSaved ? bookmarks.filter((saved) => saved.id !== study.id) : [...bookmarks, study];
}
// Reads the list again first, like Delete: another popup or tab may have changed it.
function toggleStudyBookmark(study) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const result = yield chrome.storage.local.get(BOOKMARKED_STUDIES);
        const bookmarks = (_a = result[BOOKMARKED_STUDIES]) !== null && _a !== void 0 ? _a : [];
        yield chrome.storage.local.set({ [BOOKMARKED_STUDIES]: toggleBookmark(bookmarks, study) });
        yield populateStudies();
    });
}
// Each button stores its value under the key, then the list is drawn again from the top.
function setupStudiesSwitch(storageKey, buttons) {
    buttons.forEach(([elementId, value]) => {
        var _a;
        (_a = document.getElementById(elementId)) === null || _a === void 0 ? void 0 : _a.addEventListener("click", () => __awaiter(this, void 0, void 0, function* () {
            yield chrome.storage.local.set({ [storageKey]: value });
            yield showStudiesFromTop();
        }));
    });
}
function setupStudiesView() {
    setupStudiesSwitch(STUDIES_VIEW, [["view-all", "all"], ["view-saved", "saved"]]);
}
function setupStudiesLayout() {
    setupStudiesSwitch(STUDIES_LAYOUT, [["layout-list", "list"], ["layout-cards", "cards"]]);
}
function setPressed(elementId, isPressed) {
    var _a;
    (_a = document.getElementById(elementId)) === null || _a === void 0 ? void 0 : _a.setAttribute("aria-pressed", String(isPressed));
}
function showStudiesViewState(view, layout, savedCount) {
    setPressed("view-all", view === "all");
    setPressed("view-saved", view === "saved");
    setPressed("layout-list", layout === "list");
    setPressed("layout-cards", layout === "cards");
    const countElement = document.getElementById("saved-count");
    if (countElement)
        countElement.textContent = String(savedCount);
}
// The same page as the popup, opened as a tab: it can use the whole window and stays
// open while studies are opened from it, which a popup can't do.
const TAB_VIEW_URL = "popup/popup.html?view=tab";
function isTabView() {
    var _a, _b;
    return /[?&]view=tab(&|$)/.test((_b = (_a = globalThis.location) === null || _a === void 0 ? void 0 : _a.search) !== null && _b !== void 0 ? _b : "");
}
function setupTabView() {
    const openInTab = document.getElementById("openInTab");
    if (isTabView()) {
        document.body.classList.add("is-tab");
        if (openInTab)
            openInTab.hidden = true;
        return;
    }
    openInTab === null || openInTab === void 0 ? void 0 : openInTab.addEventListener("click", () => chrome.tabs.create({ url: chrome.runtime.getURL(TAB_VIEW_URL) }));
}
// ---------- Sound choice and the user's own sound ----------
// The user's own alert sound is kept in storage.local as a data: URL: storage.sync
// allows only 8 KB per item. Only the choice ("custom") syncs, and background.ts
// plays Alert 1 on a device without the file. Files are picked in the tab view,
// because Firefox closes a popup as soon as a file dialog opens.
const CUSTOM_AUDIO = "custom";
const CUSTOM_SOUND = "customSound";
// Seconds of sound, and small enough for storage.local's 5 MB on Chrome 111-113.
const CUSTOM_SOUND_MAX_BYTES = 1024 * 1024;
const CUSTOM_SOUND_CHECK_TIMEOUT_MS = 5 * 1000;
const SETTINGS_TAB_VIEW_URL = `${TAB_VIEW_URL}&section=settings`;
// Some systems give no type, or a video/ one, for these; the file name decides then.
const AUDIO_TYPES_BY_EXTENSION = {
    mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg",
    m4a: "audio/mp4", aac: "audio/aac", flac: "audio/flac", weba: "audio/webm",
};
const BASE64_MARKER = ";base64,";
function getAudioSelect() {
    return document.getElementById("selectAudio");
}
function showCustomSoundRow() {
    var _a;
    const row = document.getElementById("customSoundRow");
    if (row)
        row.hidden = ((_a = getAudioSelect()) === null || _a === void 0 ? void 0 : _a.value) !== CUSTOM_AUDIO;
}
function setCustomSoundStatus(message, isError) {
    const status = document.getElementById("customSoundStatus");
    if (!status)
        return;
    status.textContent = message;
    status.hidden = false;
    if (isError)
        status.classList.add("is-error");
    else
        status.classList.remove("is-error");
}
function showCustomSoundName() {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const nameElement = document.getElementById("customSoundName");
        if (!nameElement)
            return;
        const result = yield chrome.storage.local.get(CUSTOM_SOUND);
        const name = (_a = result[CUSTOM_SOUND]) === null || _a === void 0 ? void 0 : _a.name;
        nameElement.textContent = typeof name === "string" ? name : "No file yet: Alert 1 plays";
    });
}
// The type the sound is stored and played as, without parameters
// ("audio/ogg; codecs=opus" is stored as "audio/ogg"), or null if it is not audio.
function getAudioType(file) {
    var _a;
    const type = file.type.split(";")[0].trim().toLowerCase();
    if (type.startsWith("audio/"))
        return type;
    const extension = file.name.includes(".") ? file.name.split(".").pop().toLowerCase() : "";
    return (_a = AUDIO_TYPES_BY_EXTENSION[extension]) !== null && _a !== void 0 ? _a : null;
}
function getCustomSoundProblem(file, audioType) {
    if (!audioType)
        return "That is not an audio file. Choose an mp3, wav or ogg file.";
    if (file.size > CUSTOM_SOUND_MAX_BYTES) {
        const megabytes = (file.size / CUSTOM_SOUND_MAX_BYTES).toFixed(1);
        return `That file is ${megabytes} MB. Choose one under 1 MB: a few seconds of sound is enough.`;
    }
    return null;
}
function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === "string"
            ? resolve(reader.result)
            : reject(new Error("The file could not be read"));
        reader.onerror = () => { var _a; return reject((_a = reader.error) !== null && _a !== void 0 ? _a : new Error("The file could not be read")); };
        reader.readAsDataURL(file);
    });
}
// Puts the stored type on the file's data: URL, in the form background.ts plays.
function toAudioDataUrl(dataUrl, audioType) {
    const markerIndex = dataUrl.indexOf(BASE64_MARKER);
    if (markerIndex === -1)
        throw new Error("The file was not read as base64");
    return `data:${audioType}${BASE64_MARKER}${dataUrl.slice(markerIndex + BASE64_MARKER.length)}`;
}
// Loads the sound the way an alert will, so a file this browser can't play is turned
// down now instead of failing silently at the next study.
function canPlaySound(src) {
    return new Promise((resolve) => {
        const audio = new Audio();
        const finish = (isPlayable) => {
            clearTimeout(timer);
            resolve(isPlayable);
        };
        const timer = setTimeout(() => finish(false), CUSTOM_SOUND_CHECK_TIMEOUT_MS);
        audio.addEventListener("loadedmetadata", () => finish(true));
        audio.addEventListener("error", () => finish(false));
        audio.preload = "metadata";
        audio.src = src;
    });
}
function saveCustomSound(file) {
    return __awaiter(this, void 0, void 0, function* () {
        const audioType = getAudioType(file);
        const problem = getCustomSoundProblem(file, audioType);
        if (problem !== null || audioType === null)
            return setCustomSoundStatus(problem !== null && problem !== void 0 ? problem : "", true);
        let dataUrl;
        try {
            dataUrl = toAudioDataUrl(yield readFileAsDataUrl(file), audioType);
        }
        catch (error) {
            console.error("Prolific Studies Notifier: could not read the custom sound", error);
            return setCustomSoundStatus("That file could not be read. Try another one.", true);
        }
        if (!(yield canPlaySound(dataUrl))) {
            return setCustomSoundStatus("This browser can't play that file. Try an mp3 or wav file.", true);
        }
        try {
            yield chrome.storage.local.set({ [CUSTOM_SOUND]: { name: file.name, dataUrl } });
        }
        catch (error) {
            console.error("Prolific Studies Notifier: could not save the custom sound", error);
            return setCustomSoundStatus("That file could not be saved. Try a smaller one.", true);
        }
        try {
            yield chrome.storage.sync.set({ audio: CUSTOM_AUDIO });
        }
        catch (error) {
            console.error("Prolific Studies Notifier: could not choose the custom sound", error);
            return setCustomSoundStatus("The file was saved, but Custom sound could not be chosen. Choose it in the list.", true);
        }
        const select = getAudioSelect();
        if (select)
            select.value = CUSTOM_AUDIO;
        showCustomSoundRow();
        yield showCustomSoundName();
        setCustomSoundStatus("Saved. Test plays it.", false);
    });
}
function setupSoundChoice() {
    return __awaiter(this, void 0, void 0, function* () {
        yield setSelectState("selectAudio", "audio", showCustomSoundRow);
        showCustomSoundRow();
        yield showCustomSoundName();
        const chooseButton = document.getElementById("chooseCustomSound");
        const fileInput = document.getElementById("customSoundFile");
        if (!chooseButton || !fileInput)
            return;
        chooseButton.addEventListener("click", () => __awaiter(this, void 0, void 0, function* () {
            if (isTabView())
                return fileInput.click();
            yield chrome.tabs.create({ url: chrome.runtime.getURL(SETTINGS_TAB_VIEW_URL) });
        }));
        fileInput.addEventListener("change", () => __awaiter(this, void 0, void 0, function* () {
            var _a;
            const file = (_a = fileInput.files) === null || _a === void 0 ? void 0 : _a[0];
            // Lets the same file be picked again after it was turned down.
            fileInput.value = "";
            if (!file)
                return;
            // One file at a time, so a slow file can't overwrite one picked after it.
            chooseButton.disabled = true;
            try {
                yield saveCustomSound(file);
            }
            finally {
                chooseButton.disabled = false;
            }
        }));
    });
}
const STUDY_LIST_KEYS = ["currentStudies", BOOKMARKED_STUDIES, OPENED_STUDY_IDS, TAKEN_STUDY_IDS];
function isStudiesSectionShown() {
    const studies = document.getElementById("studies");
    return studies !== null && !studies.hidden;
}
// Keeps an open popup or tab current while studies are found, saved or opened elsewhere.
function watchStudyChanges() {
    chrome.storage.onChanged.addListener((changes, areaName) => __awaiter(this, void 0, void 0, function* () {
        const isListChange = areaName === "local" && STUDY_LIST_KEYS.some((key) => key in changes);
        if (isListChange && isStudiesSectionShown())
            yield populateStudies();
    }));
}
const SEARCH_STUDIES = "searchStudies";
const STUDIES_SCROLL = "studiesScroll";
// Reopening soon after opening a study lands where the list was left; later, at the top.
const SCROLL_RESTORE_MAX_AGE_MS = 10 * 60 * 1000;
const SCROLL_SAVE_DELAY_MS = 150;
function getStudiesContainer() {
    return document.getElementById("studies-container");
}
function restoreStudiesScroll() {
    return __awaiter(this, void 0, void 0, function* () {
        const result = yield chrome.storage.local.get(STUDIES_SCROLL);
        const saved = result[STUDIES_SCROLL];
        if (typeof (saved === null || saved === void 0 ? void 0 : saved.top) !== "number" || typeof (saved === null || saved === void 0 ? void 0 : saved.at) !== "number")
            return;
        if (Date.now() - saved.at > SCROLL_RESTORE_MAX_AGE_MS)
            return;
        getStudiesContainer().scrollTop = saved.top;
        // Counts from this open, not from the last scroll.
        yield chrome.storage.local.set({ [STUDIES_SCROLL]: { top: saved.top, at: Date.now() } });
    });
}
let pendingScrollSave;
function saveStudiesScroll() {
    clearTimeout(pendingScrollSave);
    pendingScrollSave = undefined;
    return chrome.storage.local.set({ [STUDIES_SCROLL]: { top: getStudiesContainer().scrollTop, at: Date.now() } });
}
// The popup is destroyed when it closes (e.g. after a click opens a study), so the
// position is saved as the user scrolls.
function watchStudiesScroll() {
    getStudiesContainer().addEventListener("scroll", () => {
        clearTimeout(pendingScrollSave);
        pendingScrollSave = setTimeout(saveStudiesScroll, SCROLL_SAVE_DELAY_MS);
    });
}
// Opening a study can close the popup before a pending save runs.
function flushStudiesScrollSave() {
    if (pendingScrollSave !== undefined)
        void saveStudiesScroll();
}
const FOCUSABLE_ROW_CONTROLS = ["study-title", "open-btn", "save-btn", "delete-btn"];
function getFocusedRowControl(container) {
    const active = document.activeElement;
    if (!active)
        return null;
    const rows = Array.from(container.children);
    const rowIndex = rows.findIndex((row) => row.contains(active));
    const control = FOCUSABLE_ROW_CONTROLS.find((name) => active.classList.contains(name));
    if (rowIndex === -1 || !control)
        return null;
    return { studyId: rows[rowIndex].getAttribute("data-study-id"), control, rowIndex };
}
// Puts focus back on the same control of the same study, or of the row that took the
// place of a deleted one, so keyboard users don't drop back to the top of the page.
function restoreRowFocus(container, focused) {
    var _a, _b;
    const rows = Array.from(container.children);
    const row = (_a = rows.find((candidate) => candidate.getAttribute("data-study-id") === focused.studyId)) !== null && _a !== void 0 ? _a : rows[Math.min(focused.rowIndex, rows.length - 1)];
    (_b = row === null || row === void 0 ? void 0 : row.querySelector(`.${focused.control}`)) === null || _b === void 0 ? void 0 : _b.focus({ preventScroll: true });
}
// Swaps the rows in one step, then puts back the scroll position and keyboard focus.
// Emptying the list first would let the browser clamp the scroll position to 0 while
// the storage read is pending.
function replaceKeepingScroll(container, nodes) {
    const scrollTop = container.scrollTop;
    const focused = getFocusedRowControl(container);
    container.replaceChildren(...nodes);
    container.scrollTop = scrollTop;
    if (focused)
        restoreRowFocus(container, focused);
}
// The list draws its rows in one panel (see #studies-container.is-list in popup.css);
// cards, the empty message and a search with no match sit on the page.
function setListPanel(container, isPanel) {
    if (isPanel)
        container.classList.add("is-list");
    else
        container.classList.remove("is-list");
}
function showStudiesFromTop() {
    return __awaiter(this, arguments, void 0, function* (search = "") {
        yield populateStudies(search);
        getStudiesContainer().scrollTop = 0;
    });
}
function setVolume(volume) {
    return __awaiter(this, void 0, void 0, function* () {
        const result = yield chrome.storage.sync.get("volume");
        const vol = result["volume"];
        if (vol !== undefined) {
            volume.value = String(vol);
        }
        volume.addEventListener("change", function () {
            return __awaiter(this, void 0, void 0, function* () {
                yield chrome.storage.sync.set({ ["volume"]: parseFloat(volume.value) });
            });
        });
    });
}
document.addEventListener('DOMContentLoaded', function () {
    return __awaiter(this, void 0, void 0, function* () {
        yield chrome.action.setBadgeText({ text: '' });
        const counter = document.getElementById("counter");
        const playAudio = document.getElementById("playAudio");
        const resetValuesBtn = document.getElementById("resetValues");
        const downloadCSVButton = document.getElementById("downloadCSV");
        // Before the first await: a click on the report links must never fall through to the bare form.
        setupProblemReportLinks();
        yield renderPopup();
        setTabState("settings-tab", "settings");
        setTabState("filters-tab", "filters");
        setTabState("studies-tab", "studies");
        setupTabView();
        setupStudiesView();
        setupStudiesLayout();
        // The saved search must be in the box before the first list is drawn.
        yield setupSearch();
        yield setCurrentActiveTab();
        // A tab keeps its own scroll position; only the popup is rebuilt on every open.
        if (!isTabView()) {
            yield restoreStudiesScroll();
            watchStudiesScroll();
        }
        watchStudyChanges();
        yield setBlacklist();
        if (counter) {
            const notifiedCount = yield setCounter(counter);
            yield setupPrompts(notifiedCount);
        }
        if (playAudio) {
            playAudio.addEventListener("click", playAlert);
        }
        if (resetValuesBtn) {
            resetValuesBtn.addEventListener("dblclick", resetValues);
        }
        if (downloadCSVButton) {
            downloadCSVButton.addEventListener("click", downloadStudies);
        }
        // Turn on switch animations only once the saved states are drawn, so opening
        // the popup shows them in place instead of sliding every enabled switch on.
        requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add("is-ready")));
    });
});
function setCounter(counter) {
    return __awaiter(this, void 0, void 0, function* () {
        const result = yield chrome.storage.sync.get("counter");
        const count = result["counter"];
        if (count !== undefined) {
            counter.innerText = count.toString();
        }
        return typeof count === "number" ? count : 0;
    });
}
function playAlert() {
    return __awaiter(this, void 0, void 0, function* () {
        yield chrome.runtime.sendMessage({
            type: 'play-sound',
            target: 'background',
        });
        const playAudio = document.getElementById("playAudio");
        playAudio.disabled = true;
        playAudio.classList.remove("btn-success");
        playAudio.classList.add("btn-fail");
        setTimeout(() => {
            playAudio.disabled = false;
            playAudio.classList.remove("btn-fail");
            playAudio.classList.add("btn-success");
        }, 500);
    });
}
function resetValues() {
    return __awaiter(this, void 0, void 0, function* () {
        yield chrome.runtime.sendMessage({
            type: 'resetValues',
            target: 'background',
        });
        yield new Promise(resolve => setTimeout(resolve, 150));
        yield renderPopup();
    });
}
// New columns go last, so spreadsheets built on older exports keep working.
const CSV_COLUMNS = [
    "id", "title", "researcher", "reward", "rewardPerHour",
    "time", "timeInMinutes", "createdAt", "places"
];
function buildStudiesCsv(studies) {
    const rows = studies.map((study) => CSV_COLUMNS.map((column) => {
        const value = study[column];
        if (value === null || value === undefined)
            return "";
        return `"${String(value).replace(/"/g, '""')}"`;
    }).join(","));
    return [CSV_COLUMNS.join(","), ...rows].join("\n");
}
function downloadStudies() {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const result = yield chrome.storage.local.get("currentStudies");
        const studies = (_a = result["currentStudies"]) !== null && _a !== void 0 ? _a : [];
        const csvContent = buildStudiesCsv(studies);
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.setAttribute("href", url);
        link.setAttribute("download", "studies.csv");
        link.style.display = "none";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    });
}
// Day/month and time: the history only holds recent studies, so the year adds nothing.
function formatDate(dateStr) {
    const date = new Date(dateStr);
    const pad = (value) => (value < 10 ? `0${value}` : String(value));
    return `${pad(date.getDate())}/${pad(date.getMonth() + 1)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
function setSelectState(elementId, storageKey, callback) {
    return __awaiter(this, void 0, void 0, function* () {
        const element = document.getElementById(elementId);
        if (!element)
            return;
        const result = yield chrome.storage.sync.get(storageKey);
        if (result[storageKey] !== undefined) {
            element.value = result[storageKey];
        }
        element.addEventListener("change", () => __awaiter(this, void 0, void 0, function* () {
            yield chrome.storage.sync.set({ [storageKey]: element.value });
            if (callback) {
                callback();
            }
        }));
    });
}
function parseMoney(value) {
    return parseFloat((value === null || value === void 0 ? void 0 : value.replace(/[^\d.]/g, "")) || "0");
}
function parseTime(value) {
    if (!value)
        return 0;
    const hourMatch = value.match(/(\d+)\s*hour/);
    const minMatch = value.match(/(\d+)\s*min/);
    const hours = hourMatch ? parseInt(hourMatch[1], 10) : 0;
    const minutes = minMatch ? parseInt(minMatch[1], 10) : 0;
    return hours * 60 + minutes;
}
function parseDate(value) {
    return new Date(value || "").getTime() || 0;
}
function setTabState(elementId, storageValue) {
    const element = document.getElementById(elementId);
    if (!element)
        return;
    element.addEventListener("click", function () {
        return __awaiter(this, void 0, void 0, function* () {
            yield chrome.storage.sync.set({ ["activeTab"]: storageValue });
            yield changeTab(storageValue);
        });
    });
}
const POPUP_TABS = ["settings", "studies", "filters"];
function setCurrentActiveTab() {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b;
        const result = yield chrome.storage.sync.get("activeTab");
        const savedTab = result["activeTab"];
        if (isTabView()) {
            // Settings when opened to pick a sound file; otherwise the list it is opened for.
            const section = new URLSearchParams((_b = (_a = globalThis.location) === null || _a === void 0 ? void 0 : _a.search) !== null && _b !== void 0 ? _b : "").get("section");
            yield changeTab(section !== null && POPUP_TABS.includes(section) ? section : "studies");
            return;
        }
        // A missing or unknown tab would hide every section, leaving only the tab bar.
        yield changeTab(POPUP_TABS.includes(savedTab) ? savedTab : "settings");
    });
}
function populateStudies() {
    return __awaiter(this, arguments, void 0, function* (search = '', sort = "") {
        var _a, _b, _c, _d;
        if (!search) {
            const searchInput = document.getElementById("search-studies");
            search = searchInput.value;
        }
        if (!sort) {
            const result = yield chrome.storage.sync.get("sortStudies");
            sort = result["sortStudies"];
        }
        const studiesContainer = getStudiesContainer();
        const result = yield chrome.storage.local.get(["currentStudies", OPENED_STUDY_IDS, TAKEN_STUDY_IDS, BOOKMARKED_STUDIES, STUDIES_VIEW, STUDIES_LAYOUT]);
        const bookmarks = (_a = result[BOOKMARKED_STUDIES]) !== null && _a !== void 0 ? _a : [];
        const view = result[STUDIES_VIEW] === "saved" ? "saved" : "all";
        const layout = result[STUDIES_LAYOUT] === "cards" ? "cards" : "list";
        openedStudyIds = mergeOpenedStudyIds((_b = result[OPENED_STUDY_IDS]) !== null && _b !== void 0 ? _b : [], openedStudyIds);
        showStudiesViewState(view, layout, bookmarks.length);
        let currentStudies = view === "saved" ? [...bookmarks] : [...((_c = result["currentStudies"]) !== null && _c !== void 0 ? _c : [])];
        if (currentStudies.length === 0) {
            const message = view === "saved"
                ? "No saved studies yet. Click the star on a study to keep it here."
                : "No studies available.";
            setListPanel(studiesContainer, false);
            replaceKeepingScroll(studiesContainer, [createTextElement("p", "text-center", message)]);
            return;
        }
        if (search.trim() !== "") {
            const searchLower = search.toLowerCase();
            currentStudies = currentStudies.filter(study => {
                var _a, _b;
                const title = ((_a = study.title) === null || _a === void 0 ? void 0 : _a.toLowerCase()) || "";
                const researcher = ((_b = study.researcher) === null || _b === void 0 ? void 0 : _b.toLowerCase()) || "";
                return title.includes(searchLower) || researcher.includes(searchLower);
            });
        }
        currentStudies.sort((a, b) => {
            switch (sort) {
                case "created+":
                    return parseDate(b.createdAt) - parseDate(a.createdAt);
                case "created-":
                    return parseDate(a.createdAt) - parseDate(b.createdAt);
                case "pay+":
                    return parseMoney(b.reward) - parseMoney(a.reward);
                case "pay-":
                    return parseMoney(a.reward) - parseMoney(b.reward);
                case "payH+":
                    return parseMoney(b.rewardPerHour) - parseMoney(a.rewardPerHour);
                case "payH-":
                    return parseMoney(a.rewardPerHour) - parseMoney(b.rewardPerHour);
                case "time+":
                    if (a.timeInMinutes && b.timeInMinutes) {
                        return a.timeInMinutes - b.timeInMinutes;
                    }
                    return parseTime(a.time) - parseTime(b.time);
                case "time-":
                    if (a.timeInMinutes && b.timeInMinutes) {
                        return b.timeInMinutes - a.timeInMinutes;
                    }
                    return parseTime(b.time) - parseTime(a.time);
                default:
                    return 0;
            }
        });
        const bookmarkedIds = new Set(bookmarks.map((saved) => saved.id));
        const takenIds = new Set((_d = result[TAKEN_STUDY_IDS]) !== null && _d !== void 0 ? _d : []);
        const createItem = layout === "cards" ? createStudyCard : createStudyRow;
        const rows = currentStudies.map((study) => createItem(study, {
            isOpened: study.id !== null && openedStudyIds.includes(study.id),
            isTaken: study.id !== null && takenIds.has(study.id),
            isSaved: bookmarkedIds.has(study.id),
            onToggleSaved: () => toggleStudyBookmark(study),
            // In Saved, the star is the way to remove a study.
            onDelete: view === "all" ? () => deleteStudy(study.id) : null,
        }));
        setListPanel(studiesContainer, layout === "list" && rows.length > 0);
        replaceKeepingScroll(studiesContainer, rows);
    });
}
// Deletes from everything saved, not only the studies the search shows, and reads the
// list again first: the content script may have added studies since it was drawn.
function deleteStudy(id) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const result = yield chrome.storage.local.get("currentStudies");
        const saved = (_a = result["currentStudies"]) !== null && _a !== void 0 ? _a : [];
        yield chrome.storage.local.set({ currentStudies: saved.filter((study) => study.id !== id) });
        yield populateStudies();
    });
}
function setupSearch() {
    return __awaiter(this, void 0, void 0, function* () {
        const searchInput = document.getElementById("search-studies");
        if (!searchInput)
            return;
        searchInput.addEventListener("input", function () {
            return __awaiter(this, void 0, void 0, function* () {
                const searchValue = searchInput.value;
                // Kept until the box is cleared, so it survives the popup closing after a click.
                yield chrome.storage.local.set({ [SEARCH_STUDIES]: searchValue });
                yield showStudiesFromTop(searchValue);
            });
        });
        const result = yield chrome.storage.local.get(SEARCH_STUDIES);
        searchInput.value = result[SEARCH_STUDIES] || "";
    });
}
function changeTab(activeTab) {
    return __awaiter(this, void 0, void 0, function* () {
        const windows = [{ tab: "settings", item: "settings-tab" },
            { tab: "filters", item: "filters-tab" },
            { tab: "studies", item: "studies-tab" }
        ];
        windows.forEach(window => {
            const currentTab = window.tab;
            const currentItem = window.item;
            const currentTabElement = document.getElementById(currentTab);
            const currentItemElement = document.getElementById(currentItem);
            // The hidden attribute, not an inline display, so the CSS can lay a section out
            // (the Studies section is a flex column whose list shrinks to fit the popup).
            currentTabElement.hidden = activeTab !== currentTab;
            if (activeTab === currentTab) {
                currentItemElement.classList.add("active");
            }
            else {
                currentItemElement.classList.remove("active");
            }
        });
        if (activeTab === 'studies') {
            yield populateStudies();
        }
        else if (activeTab === 'filters') {
            yield populateBlacklists();
        }
    });
}
function setAlertState() {
    return __awaiter(this, void 0, void 0, function* () {
        const websiteButton = document.getElementById("websiteBtn");
        const titleButton = document.getElementById("titleBtn");
        const trackIds = document.getElementById("trackIds");
        const trackIdsLabel = document.getElementById("trackIdsLabel");
        const history = document.getElementById("studyHistoryLen");
        const historyLabel = document.getElementById("study-history-len-label");
        const fastMode = document.getElementById("fastMode");
        const fastModeLabel = document.getElementById("fastMode-label");
        const fastModeInterval = document.getElementById("fastModeInterval");
        const fastModeIntervalLabel = document.getElementById("fastModeInterval-label");
        const labels = [historyLabel, trackIdsLabel, fastModeLabel, fastModeIntervalLabel].filter(Boolean);
        const inputs = [history, trackIds, fastMode, fastModeInterval].filter(Boolean);
        const enableControls = () => {
            labels.forEach(el => el.classList.remove("disabled-text"));
            inputs.forEach(el => el.disabled = false);
        };
        const disableControls = () => {
            labels.forEach(el => el.classList.add("disabled-text"));
            inputs.forEach(el => el.disabled = true);
        };
        const setActiveButton = (activeBtn, inactiveBtn) => {
            activeBtn.classList.add("active");
            inactiveBtn.classList.remove("active");
        };
        const result = yield chrome.storage.sync.get("useOld");
        if (result["useOld"]) {
            disableControls();
            setActiveButton(titleButton, websiteButton);
        }
        else {
            enableControls();
            setActiveButton(websiteButton, titleButton);
        }
        websiteButton.addEventListener("click", () => __awaiter(this, void 0, void 0, function* () {
            enableControls();
            setActiveButton(websiteButton, titleButton);
            yield chrome.storage.sync.set({ useOld: false });
            const tabs = yield chrome.tabs.query({ url: "*://app.prolific.com/*" });
            tabs.forEach(tab => {
                chrome.tabs.sendMessage(tab.id, {
                    type: 'change-alert-type',
                    target: 'everything',
                    data: "website"
                });
            });
        }));
        titleButton.addEventListener("click", () => __awaiter(this, void 0, void 0, function* () {
            disableControls();
            setActiveButton(titleButton, websiteButton);
            yield chrome.storage.sync.set({ useOld: true });
            const tabs = yield chrome.tabs.query({ url: "*://app.prolific.com/*" });
            tabs.forEach(tab => {
                chrome.tabs.sendMessage(tab.id, {
                    type: 'change-alert-type',
                    target: 'content',
                    data: "title"
                });
            });
            chrome.runtime.sendMessage({
                type: 'change-alert-type',
                target: 'background',
                data: "title"
            });
        }));
    });
}
function setCheckboxState(elementId_1, storageKey_1) {
    return __awaiter(this, arguments, void 0, function* (elementId, storageKey, storageArea = chrome.storage.sync) {
        const element = document.getElementById(elementId);
        if (!element)
            return;
        const result = yield storageArea.get(storageKey);
        if (result[storageKey] !== undefined) {
            element.checked = result[storageKey];
        }
        element.addEventListener("click", function () {
            return __awaiter(this, void 0, void 0, function* () {
                yield storageArea.set({ [storageKey]: element.checked });
            });
        });
    });
}
function setInputState(elementId_1, storageKey_1) {
    return __awaiter(this, arguments, void 0, function* (elementId, storageKey, storageArea = chrome.storage.sync) {
        const element = document.getElementById(elementId);
        if (!element)
            return;
        const result = yield storageArea.get(storageKey);
        if (result[storageKey] !== undefined) {
            element.value = result[storageKey];
        }
        element.addEventListener("change", function () {
            return __awaiter(this, void 0, void 0, function* () {
                yield storageArea.set({ [storageKey]: parseFloat(element.value) });
            });
        });
    });
}
function handleBlacklistInputs() {
    return __awaiter(this, void 0, void 0, function* () {
        yield handleBlacklistInput("blacklist-name", "nameBlacklist", "name-list");
        yield handleBlacklistInput("blacklist-researcher", "researcherBlacklist", "researcher-list");
    });
}
function handleBlacklistInput(inputId, storageKey, listId) {
    return __awaiter(this, void 0, void 0, function* () {
        const blacklistInput = document.getElementById(inputId);
        yield appendBlacklistInput(blacklistInput === null || blacklistInput === void 0 ? void 0 : blacklistInput.value, storageKey);
        blacklistInput.value = '';
        yield populateBlacklist(listId, storageKey);
    });
}
function setBlacklist() {
    return __awaiter(this, void 0, void 0, function* () {
        const blacklistButton = document.getElementById("submit-blacklist");
        const blacklistNameInput = document.getElementById("blacklist-name");
        const blacklistResearcherInput = document.getElementById("blacklist-researcher");
        blacklistNameInput.addEventListener("keydown", (e) => __awaiter(this, void 0, void 0, function* () {
            if (e.key === "Enter") {
                yield handleBlacklistInput("blacklist-name", "nameBlacklist", "name-list");
            }
        }));
        blacklistResearcherInput.addEventListener("keydown", (e) => __awaiter(this, void 0, void 0, function* () {
            if (e.key === "Enter") {
                yield handleBlacklistInput("blacklist-researcher", "researcherBlacklist", "researcher-list");
            }
        }));
        if (!blacklistButton)
            return;
        blacklistButton.addEventListener("click", function () {
            return __awaiter(this, void 0, void 0, function* () {
                yield handleBlacklistInputs();
            });
        });
    });
}
function appendBlacklistInput(value, storageKey) {
    return __awaiter(this, void 0, void 0, function* () {
        if (!value)
            return;
        const currentValue = value.toLowerCase();
        let newValues;
        const currentValues = yield chrome.storage.sync.get(storageKey);
        const result = currentValues[storageKey];
        if (result !== undefined && !result.includes(currentValue)) {
            newValues = [...result, currentValue];
        }
        else {
            newValues = [currentValue];
        }
        yield chrome.storage.sync.set({ [storageKey]: newValues });
    });
}
function populateBlacklists() {
    return __awaiter(this, void 0, void 0, function* () {
        yield populateBlacklist("name-list", "nameBlacklist");
        yield populateBlacklist("researcher-list", "researcherBlacklist");
    });
}
function populateBlacklist(listId_1, storageKey_1) {
    return __awaiter(this, arguments, void 0, function* (listId, storageKey, values = []) {
        const blacklistContainer = document.getElementById(listId);
        blacklistContainer.replaceChildren();
        let currentItems;
        if (values.length === 0) {
            const result = yield chrome.storage.sync.get(storageKey);
            currentItems = result[storageKey] || [];
        }
        else {
            currentItems = values;
        }
        currentItems.forEach((item, index) => {
            blacklistContainer.append(createBlacklistChip(item, () => __awaiter(this, void 0, void 0, function* () {
                const remaining = currentItems.filter((_, i) => i !== index);
                yield chrome.storage.sync.set({ [storageKey]: remaining });
                yield populateBlacklist(listId, storageKey, remaining);
            })));
        });
    });
}
function renderPopup() {
    return __awaiter(this, void 0, void 0, function* () {
        yield setCheckboxState("autoAudio", "audioActive");
        yield setCheckboxState("showNotification", "showNotification");
        yield setCheckboxState("openProlific", "openProlific");
        yield setCheckboxState("focusProlific", "focusProlific");
        yield setCheckboxState("trackIds", "trackIds");
        yield setCheckboxState("fastMode", "fastMode", chrome.storage.local);
        yield setInputState("reward", "reward");
        yield setInputState("rewardPerHour", "rewardPerHour");
        yield setInputState("time", "time");
        yield setInputState("studyHistoryLen", "studyHistoryLen");
        yield setInputState("fastModeInterval", "fastModeInterval", chrome.storage.local);
        yield setAlertState();
        yield setupSoundChoice();
        yield setSelectState("sort-studies", "sortStudies", () => showStudiesFromTop());
        const volume = document.getElementById("volume");
        if (volume) {
            yield setVolume(volume);
        }
    });
}
function createIcon(name) {
    const icon = document.createElement("span");
    icon.className = `icon icon-${name}`;
    icon.setAttribute("aria-hidden", "true");
    return icon;
}
// Study text comes from Prolific's page (researchers write it) and blacklist words
// from the user, so both are only ever inserted as text, never parsed as HTML.
function createTextElement(tagName, className, text) {
    const element = document.createElement(tagName);
    element.className = className;
    element.textContent = text;
    return element;
}
function getStudyUrl(study) {
    var _a;
    return `https://app.prolific.com/studies/${encodeURIComponent((_a = study.id) !== null && _a !== void 0 ? _a : "")}`;
}
// A real link, so right-click > Copy link and middle-click work on it.
function createStudyLink(study, className, text) {
    const link = document.createElement("a");
    link.className = className;
    link.href = getStudyUrl(study);
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = text;
    return link;
}
function getStudyMeta(study) {
    const rewardPerHour = study.rewardPerHour ? `${study.rewardPerHour}/hr` : null;
    return [study.reward, rewardPerHour, study.time, study.places].filter(Boolean).join(" · ");
}
function watchStudyOpened(link, study, row) {
    const id = study.id;
    if (!id)
        return;
    link.addEventListener("click", () => markStudyOpened(id, row));
    link.addEventListener("auxclick", (event) => {
        if (event.button === MIDDLE_BUTTON)
            return markStudyOpened(id, row);
    });
}
// Cards spell out what the buttons do; list rows only have room for icons.
function createSaveButton(study, options, isLabelled) {
    const name = study.title || "study";
    const button = document.createElement("button");
    button.className = isLabelled ? "btn text-btn save-btn" : "icon-btn save-btn";
    // The word stays "Save": aria-pressed carries the state, and voice control
    // matches the visible word against the aria-label.
    button.append(createIcon(options.isSaved ? "star-filled" : "star"));
    if (isLabelled)
        button.append("Save");
    button.title = options.isSaved ? "Remove from saved" : "Save for later";
    button.setAttribute("aria-pressed", String(options.isSaved));
    button.setAttribute("aria-label", `Save ${name}`);
    button.addEventListener("click", options.onToggleSaved);
    return button;
}
function createDeleteButton(study, onDelete, isLabelled) {
    const button = document.createElement("button");
    button.className = isLabelled ? "btn text-btn delete-btn" : "icon-btn delete-btn";
    button.title = "Delete";
    button.setAttribute("aria-label", `Delete ${study.title || "study"}`);
    button.append(createIcon("trash"));
    if (isLabelled)
        button.append("Delete");
    button.addEventListener("click", onDelete);
    return button;
}
function createStudyShell(study, options, layoutClass) {
    var _a;
    const item = document.createElement("div");
    item.className = ["study-card", layoutClass, options.isOpened ? "is-opened" : "", options.isTaken ? "is-taken" : ""]
        .filter(Boolean).join(" ");
    item.setAttribute("data-study-id", (_a = study.id) !== null && _a !== void 0 ? _a : "");
    return item;
}
function createTitleLink(study, item) {
    const title = createStudyLink(study, "study-title", study.title || "Untitled");
    title.title = study.title || "";
    watchStudyOpened(title, study, item);
    return title;
}
function createOpenLink(study, item, isLabelled) {
    const className = isLabelled ? "btn open-btn normal-link" : "icon-btn open-btn normal-link";
    const openLink = createStudyLink(study, className, "");
    openLink.append(createIcon("external"));
    if (isLabelled)
        openLink.append("Open");
    openLink.title = "Open in a new tab";
    // The title link opens the same page, so a row's small icon is left out of the
    // Tab order. A card's labelled Open button is a visible control and keeps its stop.
    if (!isLabelled)
        openLink.tabIndex = -1;
    openLink.setAttribute("aria-label", `Open ${study.title || "study"} in a new tab`);
    watchStudyOpened(openLink, study, item);
    return openLink;
}
function createStudyActions(study, item, options, isLabelled) {
    const actions = document.createElement("div");
    actions.className = "study-actions";
    actions.append(createOpenLink(study, item, isLabelled), createSaveButton(study, options, isLabelled));
    if (options.onDelete)
        actions.append(createDeleteButton(study, options.onDelete, isLabelled));
    return actions;
}
// The researcher and when the study was found, on one line, after "Taken" if the
// user has already reserved, started or submitted it on Prolific.
function createStudySub(study, isTaken) {
    const sub = document.createElement("div");
    sub.className = "study-sub";
    if (isTaken) {
        const taken = createTextElement("span", "study-taken", "Taken");
        taken.title = "You reserved, started or submitted this study on Prolific";
        sub.append(taken);
    }
    sub.append(createTextElement("span", "study-researcher", study.researcher || "Unknown"), createTextElement("span", "study-created-at", study.createdAt ? formatDate(study.createdAt) : ""));
    return sub;
}
function createStudyRow(study, options) {
    const row = createStudyShell(study, options, "is-compact");
    row.append(createTitleLink(study, row), createTextElement("div", "study-meta", getStudyMeta(study)), createStudySub(study, options.isTaken), createStudyActions(study, row, options, false));
    return row;
}
function createLabeledText(className, label, value) {
    const element = document.createElement("div");
    element.className = className;
    const labelElement = document.createElement("strong");
    labelElement.textContent = label;
    element.append(labelElement, ` ${value}`);
    return element;
}
function createStudyCard(study, options) {
    const card = createStudyShell(study, options, "is-detailed");
    const details = [
        createStudySub(study, options.isTaken),
        createLabeledText("study-reward", "Pay:", study.reward || "N/A"),
        createTextElement("div", "study-reward-hour", study.rewardPerHour ? `${study.rewardPerHour}/hr` : ""),
        createLabeledText("study-time", "Time:", study.time || "N/A"),
        // Studies saved before 4.2.0 have no places.
        ...(study.places ? [createTextElement("div", "study-places", study.places)] : []),
    ];
    card.append(createTitleLink(study, card), ...details, createStudyActions(study, card, options, true));
    return card;
}
function createBlacklistChip(item, onRemove) {
    const chip = document.createElement("div");
    chip.className = "blacklist-card";
    const removeButton = document.createElement("button");
    removeButton.className = "remove-btn";
    removeButton.append(createIcon("close"));
    removeButton.setAttribute("aria-label", `Remove ${item}`);
    removeButton.addEventListener("click", onRemove);
    chip.append(createTextElement("span", "", item), removeButton);
    return chip;
}
