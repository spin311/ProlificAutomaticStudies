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
// "Report a problem": a GitHub issue the user opens and submits themselves. The form
// (.github/ISSUE_TEMPLATE/problem-report.yml) takes the details below in its
// "diagnostics" field. The Chrome build fills them in through the form's address;
// this Firefox build copies them to the clipboard instead (see openProblemReport).
// Only what a report needs: version, browser, settings, counts and times. Never the
// words the user blocks, study titles, researchers or a custom sound's file name.
const REPORT_FORM_URL = "https://github.com/spin311/ProlificAutomaticStudies/issues/new?template=problem-report.yml";
// GitHub refuses a new-issue address much past 8 KB.
const REPORT_MAX_URL_LENGTH = 8000;
const REPORT_MAX_DIAGNOSTICS_LENGTH = 4000;
const REPORT_PROLIFIC_TABS = "https://app.prolific.com/*";
const REPORT_STUDY_LIST_PATHS = ["/", "/studies", "/studies/"];
const REPORT_SYNC_KEYS = ["audioActive", "audio", "volume", "showNotification", "focusProlific", "openProlific",
    "useOld", "trackIds", "studyHistoryLen", "counter", "reward", "rewardPerHour", "time", "nameBlacklist",
    "researcherBlacklist"];
const REPORT_LOCAL_KEYS = ["fastMode", "fastModeInterval", "fastModeFailures", "fastModePausedUntil",
    "watchdogLastReloadAt", "currentStudies", "customSound"];
function reportSwitch(value, isOnByDefault) {
    return (typeof value === "boolean" ? value : isOnByDefault) ? "on" : "off";
}
function reportNumber(value, fallback) {
    const number = typeof value === "number" ? value : Number(value);
    return String(Number.isFinite(number) && value !== "" && value != null ? number : fallback);
}
function reportTime(value) {
    return typeof value === "number" && Number.isFinite(value) && value > 0 ? new Date(value).toISOString() : null;
}
function reportCount(value, singular, plural) {
    const count = Array.isArray(value) ? value.length : 0;
    return `${count} ${count === 1 ? singular : plural}`;
}
function describeReportSound(sync, local) {
    const audio = typeof sync.audio === "string" && sync.audio ? sync.audio : "alert1.mp3";
    const sound = audio === "custom" ? `custom sound, file ${local.customSound ? "set" : "missing"}` : audio;
    return `sound ${reportSwitch(sync.audioActive, true)} (${sound}, volume ${reportNumber(sync.volume, 100)})`;
}
function describeReportAlerts(sync, local, permission) {
    const notification = `notification ${reportSwitch(sync.showNotification, true)}`
        + (permission ? ` (Chrome permission ${permission})` : "");
    return `Alerts: ${describeReportSound(sync, local)}; ${notification}; `
        + `switch to Prolific tab ${reportSwitch(sync.focusProlific, false)}`;
}
function describeReportChecking(sync) {
    const source = sync.useOld === true ? "from the tab title" : "from the page";
    return `Checking: ${source}; open Prolific at start ${reportSwitch(sync.openProlific, false)}; `
        + `notify once per study ${reportSwitch(sync.trackIds, true)} (remember ${reportNumber(sync.studyHistoryLen, 100)})`;
}
function describeReportFastMode(local) {
    if (local.fastMode !== true)
        return "Fast mode: off";
    const failures = reportNumber(local.fastModeFailures, 0);
    const pausedUntil = reportTime(local.fastModePausedUntil);
    return `Fast mode: on, every ${reportNumber(local.fastModeInterval, 60)} s; ${failures} failed checks`
        + (pausedUntil ? `; paused until ${pausedUntil}` : "");
}
function describeReportFilters(sync) {
    return `Filters: reward ${reportNumber(sync.reward, 0)}; reward per hour ${reportNumber(sync.rewardPerHour, 0)}; `
        + `time ${reportNumber(sync.time, 0)} min; skipping ${reportCount(sync.nameBlacklist, "name", "names")}, `
        + reportCount(sync.researcherBlacklist, "researcher", "researchers");
}
function describeReportStudies(sync, local) {
    const studies = Array.isArray(local.currentStudies) ? local.currentStudies : [];
    const seen = studies
        .map((study) => study === null || study === void 0 ? void 0 : study.createdAt)
        .filter((at) => typeof at === "string")
        .sort();
    const newest = seen.length > 0 ? seen[seen.length - 1] : "never";
    return `Studies: ${studies.length} in the list, newest seen ${newest}; ${reportNumber(sync.counter, 0)} notified in total`;
}
// Counts only: a tab's address can name a study.
function describeReportProlificTabs() {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            const tabs = yield browser.tabs.query({ url: REPORT_PROLIFIC_TABS });
            const onList = tabs.filter((tab) => {
                var _a;
                try {
                    return REPORT_STUDY_LIST_PATHS.includes(new URL((_a = tab.url) !== null && _a !== void 0 ? _a : "").pathname);
                }
                catch (_b) {
                    return false;
                }
            });
            return `Prolific tabs: ${tabs.length} open, ${onList.length} on the studies list`;
        }
        catch (error) {
            return `Prolific tabs: unknown (${reportErrorMessage(error)})`;
        }
    });
}
function collectDiagnostics() {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const [sync, local, tabs] = yield Promise.all([
            browser.storage.sync.get(REPORT_SYNC_KEYS),
            browser.storage.local.get(REPORT_LOCAL_KEYS),
            describeReportProlificTabs(),
        ]);
        const watchdog = (_a = reportTime(local.watchdogLastReloadAt)) !== null && _a !== void 0 ? _a : "never";
        return [
            `Extension: ${browser.runtime.getManifest().version}`,
            `Browser: ${navigator.userAgent}`,
            `Language: ${browser.i18n.getUILanguage()}`,
            describeReportAlerts(sync, local, null),
            describeReportChecking(sync),
            describeReportFastMode(local),
            describeReportFilters(sync),
            tabs,
            describeReportStudies(sync, local),
            `Tab watchdog: last reload ${watchdog}`,
        ].join("\n");
    });
}
function truncateReport(text, max) {
    return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
// Encoded, a character can take 9 of the address's characters: cut from the end until it fits.
function buildReportUrl(diagnostics) {
    const url = new URL(REPORT_FORM_URL);
    if (diagnostics === null)
        return url.href;
    let text = truncateReport(diagnostics, REPORT_MAX_DIAGNOSTICS_LENGTH);
    url.searchParams.set("diagnostics", text);
    while (url.href.length > REPORT_MAX_URL_LENGTH && text.length > 1) {
        text = truncateReport(text, Math.floor(text.length * 0.9));
        url.searchParams.set("diagnostics", text);
    }
    return url.href;
}
function reportErrorMessage(error) {
    return error instanceof Error ? error.message : String(error);
}
function collectDiagnosticsOrNote() {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            return yield collectDiagnostics();
        }
        catch (error) {
            return `Diagnostics unavailable: ${reportErrorMessage(error)}`;
        }
    });
}
function openReportTab(url) {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            yield browser.tabs.create({ url, active: true });
        }
        catch (error) {
            console.error("Prolific Studies Notifier: could not open the report tab", error);
            window.open(url, "_blank", "noopener");
        }
    });
}
// Firefox: the add-on declares that it collects no data, so the details never go
// into the form's address. They go to the clipboard, and the form asks the user to
// paste them; if the clipboard refuses, the form opens without them.
const REPORT_PASTE_NOTE = "The popup copied the details to your clipboard: replace this line with them (Ctrl+V, or Cmd+V on a Mac).";
function copyReportDiagnostics(text) {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            yield navigator.clipboard.writeText(text);
            return true;
        }
        catch (error) {
            console.warn("Prolific Studies Notifier: could not copy the diagnostics", error);
            return false;
        }
    });
}
// Once per click: a double click would otherwise open two forms. Never rejects.
let isReportOpening = false;
function openProblemReport() {
    return __awaiter(this, void 0, void 0, function* () {
        if (isReportOpening)
            return;
        isReportOpening = true;
        try {
            const isCopied = yield copyReportDiagnostics(yield collectDiagnosticsOrNote());
            yield openReportTab(buildReportUrl(isCopied ? REPORT_PASTE_NOTE : null));
        }
        finally {
            isReportOpening = false;
        }
    });
}
// The footer's "Report a problem" and the review card's "Not working? Report it" are
// links to the bare form, so they still work if this script doesn't run.
function setupProblemReportLinks() {
    var _a;
    for (const id of ["reportProblem", "reviewReport"]) {
        (_a = document.getElementById(id)) === null || _a === void 0 ? void 0 : _a.addEventListener("click", (event) => {
            event.preventDefault();
            void openProblemReport();
        });
    }
}
