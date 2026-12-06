// "Report a problem" (chrome|firefox/dist/problemReport.js): opens the GitHub issue
// form with what a report needs to be acted on, and never anything the user typed
// or read on Prolific (blocked words, study titles, researchers).
// Run: node --test tests/*.test.js
const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createChrome, createStorage, loadScripts, dist, settle } = require("./support/sandbox");

const FORM_URL = "https://github.com/spin311/ProlificAutomaticStudies/issues/new?template=problem-report.yml";
const SECRET_NAME = "Secret study word";
const SECRET_RESEARCHER = "Dr Private Lab";

const study = (id, createdAt) => ({ id, title: `${SECRET_NAME} ${id}`, researcher: SECRET_RESEARCHER, createdAt });

const SYNC = {
    audioActive: true,
    audio: "alert2.mp3",
    volume: 40,
    showNotification: true,
    focusProlific: false,
    openProlific: true,
    useOld: false,
    trackIds: true,
    studyHistoryLen: 100,
    counter: 512,
    reward: 1.5,
    rewardPerHour: 9,
    time: 0,
    nameBlacklist: [SECRET_NAME, "survey"],
    researcherBlacklist: [SECRET_RESEARCHER],
};
const LOCAL = {
    fastMode: true,
    fastModeInterval: 90,
    fastModeFailures: 2,
    fastModePausedUntil: Date.UTC(2026, 11, 6, 9, 0, 0),
    watchdogLastReloadAt: Date.UTC(2026, 11, 6, 7, 30, 0),
    currentStudies: [study("a1", "2026-12-06T08:00:00.000Z"), study("a2", "2026-12-05T20:00:00.000Z")],
};
const TABS = [
    { id: 1, url: "https://app.prolific.com/studies" },
    { id: 2, url: "https://app.prolific.com/submissions/abc" },
    { id: 3, url: "https://example.com/" },
];

// Two elements the popup wires up: the footer link and the review card's link.
class FakeLink {
    constructor() {
        this.listeners = {};
    }
    addEventListener(type, listener) {
        this.listeners[type] = listener;
    }
    async click() {
        const event = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
        await this.listeners.click?.(event);
        return event;
    }
}

function load(build, { sync = SYNC, local = LOCAL, tabs = TABS, clipboard, brokenStorage = false, permission = "granted" } = {}) {
    const storage = createStorage({ sync, local });
    if (brokenStorage) storage.sync.get = async () => { throw new Error("storage is gone"); };
    const { chrome, calls } = createChrome({ storage, tabs });
    chrome.runtime.getManifest = () => ({ version: "4.5.0" });
    chrome.notifications.getPermissionLevel = async () => permission;
    const writes = [];
    const navigator = {
        userAgent: "Mozilla/5.0 (X11; Linux x86_64) Chrome/131.0.0.0 Safari/537.36",
        clipboard: clipboard ?? { writeText: async (text) => { writes.push(text); } },
    };
    const elements = { reportProblem: new FakeLink(), reviewReport: new FakeLink() };
    const document = { getElementById: (id) => elements[id] ?? null };
    const report = loadScripts([dist(build, "problemReport.js")], { chrome, globals: { navigator, document } });
    return { report, calls, writes, elements };
}

const diagnosticsOf = (url) => new URL(url).searchParams.get("diagnostics");

for (const build of ["chrome", "firefox"]) {
    describe(`${build} problem report`, () => {
        test("describes the version, browser, settings and the Prolific tab", async () => {
            // Arrange
            const { report } = load(build);

            // Act
            const text = await report.collectDiagnostics();

            // Assert
            assert.match(text, /^Extension: 4\.5\.0$/m);
            assert.match(text, /^Browser: Mozilla\/5\.0 .*Chrome\/131/m);
            assert.match(text, /^Language: en-US$/m);
            assert.match(text, /^Alerts: sound on \(alert2\.mp3, volume 40\); notification on/m);
            assert.match(text, /switch to Prolific tab off/);
            assert.match(text, /^Checking: from the page; open Prolific at start on; notify once per study on \(remember 100\)$/m);
            assert.match(text, /^Fast mode: on, every 90 s; 2 failed checks; paused until 2026-12-06T09:00:00\.000Z$/m);
            assert.match(text, /^Filters: reward 1\.5; reward per hour 9; time 0 min; skipping 2 names, 1 researcher$/m);
            assert.match(text, /^Prolific tabs: 2 open, 1 on the studies list$/m);
            assert.match(text, /^Studies: 2 in the list, newest seen 2026-12-06T08:00:00\.000Z; 512 notified in total$/m);
            assert.match(text, /^Tab watchdog: last reload 2026-12-06T07:30:00\.000Z$/m);
        });

        test("never includes blocked words, study titles or researchers", async () => {
            // Arrange
            const { report } = load(build);

            // Act
            const text = await report.collectDiagnostics();

            // Assert
            assert.ok(!text.includes(SECRET_NAME), text);
            assert.ok(!text.includes(SECRET_RESEARCHER), text);
            assert.ok(!text.includes("survey"), text);
        });

        test("describes a fresh install from the defaults", async () => {
            // Arrange
            const { report } = load(build, { sync: {}, local: {}, tabs: [] });

            // Act
            const text = await report.collectDiagnostics();

            // Assert
            assert.match(text, /^Alerts: sound on \(alert1\.mp3, volume 100\); notification on/m);
            assert.match(text, /^Checking: from the page; open Prolific at start off; notify once per study on \(remember 100\)$/m);
            assert.match(text, /^Fast mode: off$/m);
            assert.match(text, /^Filters: reward 0; reward per hour 0; time 0 min; skipping 0 names, 0 researchers$/m);
            assert.match(text, /^Prolific tabs: 0 open, 0 on the studies list$/m);
            assert.match(text, /^Studies: 0 in the list, newest seen never; 0 notified in total$/m);
            assert.match(text, /^Tab watchdog: last reload never$/m);
        });

        test("names the tab title mode and a custom sound without its file name", async () => {
            // Arrange
            const sync = { ...SYNC, useOld: true, audio: "custom" };
            const local = { ...LOCAL, customSound: { name: "my-private-song.mp3", dataUrl: "data:audio/mpeg;base64,AA" } };
            const { report } = load(build, { sync, local });

            // Act
            const text = await report.collectDiagnostics();

            // Assert
            assert.match(text, /^Checking: from the tab title;/m);
            assert.match(text, /sound on \(custom sound, file set, volume 40\)/);
            assert.ok(!text.includes("my-private-song"), text);
        });

        test("opens the form once on a double click", async () => {
            // Arrange
            const { report, calls } = load(build);

            // Act
            await Promise.all([report.openProblemReport(), report.openProblemReport()]);

            // Assert
            assert.equal(calls.createdTabs.length, 1);
            assert.ok(calls.createdTabs[0].url.startsWith(FORM_URL), calls.createdTabs[0].url);
        });

        test("still opens the form when the settings can't be read", async () => {
            // Arrange
            const { report, calls } = load(build, { brokenStorage: true });

            // Act
            await report.openProblemReport();

            // Assert
            assert.equal(calls.createdTabs.length, 1);
            assert.ok(calls.createdTabs[0].url.startsWith(FORM_URL));
        });

        test("the footer and review card links open the report instead of the bare form", async () => {
            // Arrange
            const { report, calls, elements } = load(build);
            report.setupProblemReportLinks();

            // Act
            const footerClick = await elements.reportProblem.click();
            await settle();
            const cardClick = await elements.reviewReport.click();
            await settle();

            // Assert
            assert.ok(footerClick.defaultPrevented);
            assert.ok(cardClick.defaultPrevented);
            assert.equal(calls.createdTabs.length, 2);
        });
    });
}

describe("chrome problem report", () => {
    test("fills the diagnostics into the form's address", async () => {
        // Arrange
        const { report, calls, writes } = load("chrome");

        // Act
        await report.openProblemReport();

        // Assert
        const diagnostics = diagnosticsOf(calls.createdTabs[0].url);
        assert.match(diagnostics, /^Extension: 4\.5\.0$/m);
        assert.match(diagnostics, /notification on \(Chrome permission granted\)/);
        assert.deepEqual(writes, []);
    });

    test("says when Chrome has blocked the extension's notifications", async () => {
        // Arrange
        const { report } = load("chrome", { permission: "denied" });

        // Act
        const text = await report.collectDiagnostics();

        // Assert
        assert.match(text, /notification on \(Chrome permission denied\)/);
    });

    test("keeps the form's address under GitHub's limit", async () => {
        // Arrange
        const { report } = load("chrome");

        // Act
        const url = report.buildReportUrl("é".repeat(20000));

        // Assert
        assert.ok(url.length <= 8000, String(url.length));
    });
});

describe("firefox problem report", () => {
    test("copies the diagnostics to the clipboard and keeps them out of the address", async () => {
        // Arrange
        const { report, calls, writes } = load("firefox");

        // Act
        await report.openProblemReport();

        // Assert
        assert.equal(writes.length, 1);
        assert.match(writes[0], /^Extension: 4\.5\.0$/m);
        const diagnostics = diagnosticsOf(calls.createdTabs[0].url);
        assert.doesNotMatch(diagnostics, /4\.5\.0|Mozilla|alert2/);
        assert.match(diagnostics, /clipboard/i);
    });

    test("opens the bare form when the clipboard refuses", async () => {
        // Arrange
        const clipboard = { writeText: async () => { throw new Error("no clipboard"); } };
        const { report, calls } = load("firefox", { clipboard });

        // Act
        await report.openProblemReport();

        // Assert
        assert.equal(calls.createdTabs.length, 1);
        assert.equal(diagnosticsOf(calls.createdTabs[0].url), null);
    });
});

// The shipped popup (prod/popup/popup.html): one Donate (the header button), the
// report link in the footer, and no store search that Firefox users can't use.
describe("popup footer", () => {
    for (const build of ["chrome", "firefox"]) {
        const html = fs.readFileSync(path.join(__dirname, "..", build, "prod", "popup", "popup.html"), "utf8");
        const footer = html.slice(html.indexOf('<footer class="app-footer">'), html.indexOf("</footer>"));

        test(`${build}: the footer has Report a problem and no Donate or store search`, () => {
            assert.match(footer, /id="reportProblem"[^>]*>Report a problem</);
            assert.doesNotMatch(footer, /donate/i);
            assert.doesNotMatch(footer, /chromewebstore\.google\.com\/search/);
            assert.equal((html.match(/svitspindler\.com\/donate/g) ?? []).length, 1);
        });

        test(`${build}: the report script loads before the popup script`, () => {
            const reportAt = html.indexOf('src="../dist/problemReport.js"');
            assert.ok(reportAt > 0 && reportAt < html.indexOf('src="../dist/popup.js"'));
            assert.match(html, /id="reviewReport"/);
        });
    }
});
