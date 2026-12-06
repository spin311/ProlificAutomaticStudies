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

type ReportValues = Record<string, any>;

function reportSwitch(value: unknown, isOnByDefault: boolean): string {
    return (typeof value === "boolean" ? value : isOnByDefault) ? "on" : "off";
}

function reportNumber(value: unknown, fallback: number): string {
    const number = typeof value === "number" ? value : Number(value);
    return String(Number.isFinite(number) && value !== "" && value != null ? number : fallback);
}

function reportTime(value: unknown): string | null {
    return typeof value === "number" && Number.isFinite(value) && value > 0 ? new Date(value).toISOString() : null;
}

function reportCount(value: unknown, singular: string, plural: string): string {
    const count = Array.isArray(value) ? value.length : 0;
    return `${count} ${count === 1 ? singular : plural}`;
}

function describeReportSound(sync: ReportValues, local: ReportValues): string {
    const audio = typeof sync.audio === "string" && sync.audio ? sync.audio : "alert1.mp3";
    const sound = audio === "custom" ? `custom sound, file ${local.customSound ? "set" : "missing"}` : audio;
    return `sound ${reportSwitch(sync.audioActive, true)} (${sound}, volume ${reportNumber(sync.volume, 100)})`;
}

function describeReportAlerts(sync: ReportValues, local: ReportValues, permission: string | null): string {
    const notification = `notification ${reportSwitch(sync.showNotification, true)}`
        + (permission ? ` (Chrome permission ${permission})` : "");
    return `Alerts: ${describeReportSound(sync, local)}; ${notification}; `
        + `switch to Prolific tab ${reportSwitch(sync.focusProlific, false)}`;
}

function describeReportChecking(sync: ReportValues): string {
    const source = sync.useOld === true ? "from the tab title" : "from the page";
    return `Checking: ${source}; open Prolific at start ${reportSwitch(sync.openProlific, false)}; `
        + `notify once per study ${reportSwitch(sync.trackIds, true)} (remember ${reportNumber(sync.studyHistoryLen, 100)})`;
}

function describeReportFastMode(local: ReportValues): string {
    if (local.fastMode !== true) return "Fast mode: off";
    const failures = reportNumber(local.fastModeFailures, 0);
    const pausedUntil = reportTime(local.fastModePausedUntil);
    return `Fast mode: on, every ${reportNumber(local.fastModeInterval, 60)} s; ${failures} failed checks`
        + (pausedUntil ? `; paused until ${pausedUntil}` : "");
}

function describeReportFilters(sync: ReportValues): string {
    return `Filters: reward ${reportNumber(sync.reward, 0)}; reward per hour ${reportNumber(sync.rewardPerHour, 0)}; `
        + `time ${reportNumber(sync.time, 0)} min; skipping ${reportCount(sync.nameBlacklist, "name", "names")}, `
        + reportCount(sync.researcherBlacklist, "researcher", "researchers");
}

function describeReportStudies(sync: ReportValues, local: ReportValues): string {
    const studies: unknown[] = Array.isArray(local.currentStudies) ? local.currentStudies : [];
    const seen = studies
        .map((study) => (study as { createdAt?: unknown })?.createdAt)
        .filter((at): at is string => typeof at === "string")
        .sort();
    const newest = seen.length > 0 ? seen[seen.length - 1] : "never";
    return `Studies: ${studies.length} in the list, newest seen ${newest}; ${reportNumber(sync.counter, 0)} notified in total`;
}

// Counts only: a tab's address can name a study.
async function describeReportProlificTabs(): Promise<string> {
    try {
        const tabs = await browser.tabs.query({url: REPORT_PROLIFIC_TABS});
        const onList = tabs.filter((tab) => {
            try {
                return REPORT_STUDY_LIST_PATHS.includes(new URL(tab.url ?? "").pathname);
            } catch {
                return false;
            }
        });
        return `Prolific tabs: ${tabs.length} open, ${onList.length} on the studies list`;
    } catch (error) {
        return `Prolific tabs: unknown (${reportErrorMessage(error)})`;
    }
}

async function collectDiagnostics(): Promise<string> {
    const [sync, local, tabs] = await Promise.all([
        browser.storage.sync.get(REPORT_SYNC_KEYS),
        browser.storage.local.get(REPORT_LOCAL_KEYS),
        describeReportProlificTabs(),
    ]);
    const watchdog = reportTime(local.watchdogLastReloadAt) ?? "never";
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
}

function truncateReport(text: string, max: number): string {
    return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

// Encoded, a character can take 9 of the address's characters: cut from the end until it fits.
function buildReportUrl(diagnostics: string | null): string {
    const url = new URL(REPORT_FORM_URL);
    if (diagnostics === null) return url.href;
    let text = truncateReport(diagnostics, REPORT_MAX_DIAGNOSTICS_LENGTH);
    url.searchParams.set("diagnostics", text);
    while (url.href.length > REPORT_MAX_URL_LENGTH && text.length > 1) {
        text = truncateReport(text, Math.floor(text.length * 0.9));
        url.searchParams.set("diagnostics", text);
    }
    return url.href;
}

function reportErrorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

async function collectDiagnosticsOrNote(): Promise<string> {
    try {
        return await collectDiagnostics();
    } catch (error) {
        return `Diagnostics unavailable: ${reportErrorMessage(error)}`;
    }
}

async function openReportTab(url: string): Promise<void> {
    try {
        await browser.tabs.create({url, active: true});
    } catch (error) {
        console.error("Prolific Studies Notifier: could not open the report tab", error);
        window.open(url, "_blank", "noopener");
    }
}

// Firefox: the add-on declares that it collects no data, so the details never go
// into the form's address. They go to the clipboard, and the form asks the user to
// paste them; if the clipboard refuses, the form opens without them.
const REPORT_PASTE_NOTE = "The popup copied the details to your clipboard: replace this line with them (Ctrl+V, or Cmd+V on a Mac).";

async function copyReportDiagnostics(text: string): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch (error) {
        console.warn("Prolific Studies Notifier: could not copy the diagnostics", error);
        return false;
    }
}

// Once per click: a double click would otherwise open two forms. Never rejects.
let isReportOpening = false;

async function openProblemReport(): Promise<void> {
    if (isReportOpening) return;
    isReportOpening = true;
    try {
        const isCopied = await copyReportDiagnostics(await collectDiagnosticsOrNote());
        await openReportTab(buildReportUrl(isCopied ? REPORT_PASTE_NOTE : null));
    } finally {
        isReportOpening = false;
    }
}

// The footer's "Report a problem" and the review card's "Not working? Report it" are
// links to the bare form, so they still work if this script doesn't run.
function setupProblemReportLinks(): void {
    for (const id of ["reportProblem", "reviewReport"]) {
        document.getElementById(id)?.addEventListener("click", (event: Event) => {
            event.preventDefault();
            void openProblemReport();
        });
    }
}
