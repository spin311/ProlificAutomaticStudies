// Background script (chrome|firefox/dist/background.js): reliability behaviour.
// Run: node --test tests/
const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const { createChrome, createStorage, loadScripts, dist, startClock, advance, settle } = require("./support/sandbox");

const PROLIFIC_TABS = [
    { id: 1, url: "https://app.prolific.com/studies" },
    { id: 2, url: "https://app.prolific.com/" },
    { id: 3, url: "https://app.prolific.com/submissions" },
    { id: 4, url: "https://app.prolific.com/studies/0123456789abcdef01234567" },
    { id: 5, url: "https://example.com/studies" },
];

const BUILDS = ["chrome", "firefox"];

for (const build of BUILDS) {
  describe(build, () => {
    function loadBackground({ tabs = [], sync = {}, local = {}, audioFails = false } = {}) {
        const storage = createStorage({ sync, local });
        const { chrome, calls } = createChrome({ storage, tabs });
        const quietConsole = { ...console, error: (...args) => calls.errors.push(args) };
        calls.sounds = [];
        // Firefox plays sounds from the background page with new Audio().
        class FakeAudio {
            constructor(src) {
                this.src = src;
            }
            load() {}
            async play() {
                if (audioFails) throw new Error("audio blocked");
                calls.sounds.push({ volume: this.volume, src: this.src });
            }
        }
        loadScripts([dist(build, "background.js")], { chrome, globals: { Audio: FakeAudio }, consoleOverride: quietConsole });
        return { chrome, calls, storage };
    }

    const study = { id: "0123456789abcdef01234567", title: "A study", researcher: "A lab", reward: "£1.00" };

    test("reloads open Prolific Studies tabs after the extension updates", async () => {
        // Arrange
        const { chrome, calls } = loadBackground({ tabs: PROLIFIC_TABS });

        // Act
        await chrome.runtime.onInstalled.fire({ reason: "update" });

        // Assert: only the Studies list, never a study, submission or other site
        assert.deepEqual(calls.reloads, [1, 2]);
    });

    test("keeps the Studies list when the extension updates", async () => {
        // Arrange
        const { chrome, storage } = loadBackground({ local: { currentStudies: [study] } });

        // Act
        await chrome.runtime.onInstalled.fire({ reason: "update" });

        // Assert
        assert.deepEqual(storage.local.data.currentStudies, [study]);
    });

    test("moves a Studies list kept in synced storage before 3.5.0 to local storage", async () => {
        // Arrange
        const { chrome, storage } = loadBackground({ sync: { currentStudies: [study] } });

        // Act
        await chrome.runtime.onInstalled.fire({ reason: "update" });

        // Assert
        assert.deepEqual(storage.local.data.currentStudies, [study]);
        assert.equal("currentStudies" in storage.sync.data, false);
    });

    test("keeps the local Studies list over an old synced copy and drops that copy", async () => {
        // Arrange
        const oldStudy = { ...study, id: "fedcba9876543210fedcba98" };
        const { chrome, storage } = loadBackground({ sync: { currentStudies: [oldStudy] }, local: { currentStudies: [study] } });

        // Act
        await chrome.runtime.onInstalled.fire({ reason: "update" });

        // Assert
        assert.deepEqual(storage.local.data.currentStudies, [study]);
        assert.equal("currentStudies" in storage.sync.data, false);
    });

    test("drops a synced Studies list that is not a list without touching the local one", async () => {
        // Arrange
        const { chrome, storage } = loadBackground({ sync: { currentStudies: "broken" }, local: { currentStudies: [study] } });

        // Act
        await chrome.runtime.onInstalled.fire({ reason: "update" });

        // Assert
        assert.deepEqual(storage.local.data.currentStudies, [study]);
        assert.equal("currentStudies" in storage.sync.data, false);
    });

    test("still reloads the Studies tabs when moving the synced Studies list fails", async () => {
        // Arrange
        const { chrome, calls, storage } = loadBackground({ tabs: PROLIFIC_TABS, sync: { currentStudies: [study] } });
        storage.sync.remove = async () => {
            throw new Error("sync unavailable");
        };

        // Act
        await chrome.runtime.onInstalled.fire({ reason: "update" });

        // Assert
        assert.deepEqual(calls.reloads, [1, 2]);
        assert.ok(calls.errors.some(([text]) => String(text).includes("could not move the synced Studies list")));
    });

    test("reloads open Prolific Studies tabs after a fresh install", async (t) => {
        // Arrange
        startClock(t);
        const { chrome, calls } = loadBackground({ tabs: PROLIFIC_TABS });

        // Act: the install handler waits a second before opening the welcome page
        const installed = chrome.runtime.onInstalled.fire({ reason: "install" });
        await advance(t, 2000);
        await installed;

        // Assert
        assert.deepEqual(calls.reloads, [1, 2]);
    });

    test("does not reload tabs when Chrome itself updates", async () => {
        // Arrange
        const { chrome, calls } = loadBackground({ tabs: PROLIFIC_TABS });

        // Act
        await chrome.runtime.onInstalled.fire({ reason: "chrome_update" });

        // Assert
        assert.deepEqual(calls.reloads, []);
    });

    test("keeps the Prolific tab from being unloaded by Chrome", async () => {
        // Arrange
        const { chrome, calls } = loadBackground();

        // Act
        await chrome.runtime.onMessage.fire({ target: "background", type: "keep-tab-alive" }, { tab: { id: 7 } });

        // Assert
        assert.deepEqual(calls.tabUpdates, [{ tabId: 7, props: { autoDiscardable: false } }]);
    });

    test("still shows the study notification when the alert sound fails", async () => {
        // Arrange
        const { chrome, calls } = loadBackground({ audioFails: true });
        chrome.offscreen.createDocument = async () => {
            throw new Error("offscreen document could not be created");
        };
        chrome.tabs.executeScript = async () => {
            throw new Error("no permission to inject into the active tab");
        };

        // Act
        await chrome.runtime.onMessage.fire({ target: "background", type: "new-studies", data: [study] }, {});
        await new Promise((resolve) => setTimeout(resolve, 20));

        // Assert
        assert.equal(calls.notifications.length, 1);
        assert.equal(calls.notifications[0].id, study.id);
        assert.ok(calls.errors.length >= 1);
    });

    test("tells the user when fast mode pauses", async () => {
        // Arrange
        const { chrome, calls } = loadBackground();

        // Act
        await chrome.runtime.onMessage.fire(
            { target: "background", type: "fast-mode-paused", data: { reason: "rate-limited", minutes: 60 } },
            {}
        );

        // Assert
        assert.equal(calls.notifications.length, 1);
        assert.equal(calls.notifications[0].id, "fast-mode-paused");
        assert.match(calls.notifications[0].title, /60 minutes/);
    });

    describe("tab title detection", () => {
        const TITLE_MODE = { useOld: true, prolificTitle: "Prolific", audioActive: false };
        const prolificTab = (title) => ({ id: 1, url: "https://app.prolific.com/studies", title, status: "complete" });

        test("alerts when Prolific updates the study count in the title without reloading", async () => {
            // Arrange: title mode was chosen earlier, so the listener is set up at startup
            const { chrome, calls, storage } = loadBackground({ sync: TITLE_MODE });
            await settle();

            // Act: Prolific's page rewrites document.title in place, so only the title changes
            await chrome.tabs.onUpdated.fire(1, { title: "(2) Prolific" }, prolificTab("(2) Prolific"));

            // Assert
            assert.equal(calls.notifications.length, 1);
            assert.equal(storage.sync.data.counter, 2);
        });

        test("alerts once when Tab title is chosen again while it is already on", async () => {
            // Arrange: set up at startup, then the popup's Tab title button is clicked twice
            const { chrome, calls, storage } = loadBackground({ sync: TITLE_MODE });
            await settle();
            const chooseTitleMode = { target: "background", type: "change-alert-type", data: "title" };
            await chrome.runtime.onMessage.fire(chooseTitleMode, {});
            await chrome.runtime.onMessage.fire(chooseTitleMode, {});

            // Act
            await chrome.tabs.onUpdated.fireConcurrently(1, { title: "(2) Prolific" }, prolificTab("(2) Prolific"));

            // Assert
            assert.equal(calls.notifications.length, 1);
            assert.equal(storage.sync.data.counter, 2);
        });

        test("does not alert again for tab updates that keep the same title", async () => {
            // Arrange
            const { chrome, calls, storage } = loadBackground({ sync: TITLE_MODE });
            await settle();
            await chrome.tabs.onUpdated.fire(1, { title: "(2) Prolific" }, prolificTab("(2) Prolific"));

            // Act: e.g. the favicon finishes loading
            await chrome.tabs.onUpdated.fire(1, { favIconUrl: "https://app.prolific.com/favicon.ico" }, prolificTab("(2) Prolific"));

            // Assert
            assert.equal(calls.notifications.length, 1);
            assert.equal(storage.sync.data.counter, 2);
        });
    });

    test("does not open a study page when the fast mode notice is clicked", async () => {
        // Arrange
        const { chrome, calls } = loadBackground();

        // Act
        await chrome.notifications.onClicked.fire("fast-mode-paused");

        // Assert
        assert.deepEqual(calls.createdTabs, [{ url: "https://app.prolific.com/studies", active: true }]);
    });

    test("opens the Studies page, not a made-up study address, from a notification without a study", async () => {
        // Arrange: tab title detection knows only that the count went up
        const { chrome, calls } = loadBackground({ sync: { useOld: true, prolificTitle: "Prolific", audioActive: false } });
        await settle();
        await chrome.tabs.onUpdated.fire(1, { title: "(1) Prolific" },
            { id: 1, url: "https://app.prolific.com/studies", title: "(1) Prolific", status: "complete" });
        const [{ id }] = calls.notifications;

        // Act: the browser makes up an id when it is given none, so ours must be set
        assert.notEqual(id, "");
        await chrome.notifications.onClicked.fire(id);
        await chrome.notifications.onButtonClicked.fire(id, 0);

        // Assert
        const studiesPage = { url: "https://app.prolific.com/studies", active: true };
        assert.deepEqual(calls.createdTabs, [studiesPage, studiesPage]);
    });

    test("opens the study from a notification that names one", async () => {
        // Arrange
        const { chrome, calls } = loadBackground();

        // Act
        await chrome.notifications.onClicked.fire(study.id);

        // Assert
        assert.deepEqual(calls.createdTabs, [{ url: `https://app.prolific.com/studies/${study.id}`, active: true }]);
    });

    test("shows the notification without waiting for a sound that never starts", async () => {
        // Arrange
        const { chrome, calls } = loadBackground();
        chrome.offscreen.createDocument = () => new Promise(() => {});
        chrome.runtime.getURL = (file) => file;

        // Act
        void chrome.runtime.onMessage.fire({ target: "background", type: "new-studies", data: [study] }, {});
        await settle();
        await new Promise((resolve) => setTimeout(resolve, 20));

        // Assert
        assert.equal(calls.notifications.length, 1);
    });

    test("still counts the study when switching to the Prolific tab fails", async () => {
        // Arrange
        const { chrome, calls, storage } = loadBackground({ sync: { focusProlific: true } });
        chrome.tabs.query = async () => {
            throw new Error("tabs cannot be changed right now");
        };

        // Act
        await chrome.runtime.onMessage.fire({ target: "background", type: "new-studies", data: [study] }, {});
        await new Promise((resolve) => setTimeout(resolve, 20));

        // Assert
        assert.equal(calls.notifications.length, 1);
        assert.equal(storage.sync.data.counter, 1);
    });

    const manyStudies = (count) => Array.from({ length: count }, (_, i) => (
        { ...study, id: String(i).padStart(24, "0"), title: `Study ${i}`, reward: `£${i}.00` }
    ));

    test("shows the three best-paid studies and one summary when many arrive at once", async (t) => {
        // Arrange
        startClock(t);
        const { chrome, calls } = loadBackground();

        // Act
        const handled = chrome.runtime.onMessage.fire({ target: "background", type: "new-studies", data: manyStudies(30) }, {});
        await advance(t, 60000);
        await handled;

        // Assert
        assert.deepEqual(calls.notifications.slice(0, 3).map((n) => n.title.split("\n")[0]), ["Study 29", "Study 28", "Study 27"]);
        assert.equal(calls.notifications.length, 4);
        assert.equal(calls.notifications[3].title, "27 more new studies");

        await chrome.notifications.onClicked.fire(calls.notifications[3].id);
        assert.equal(calls.createdTabs.at(-1).url, "https://app.prolific.com/studies");
    });

    test("names every study when only four arrive at once", async (t) => {
        // Arrange
        startClock(t);
        const { chrome, calls } = loadBackground();

        // Act
        const handled = chrome.runtime.onMessage.fire({ target: "background", type: "new-studies", data: manyStudies(4) }, {});
        await advance(t, 60000);
        await handled;

        // Assert
        assert.deepEqual(calls.notifications.map((n) => n.title.split("\n")[0]), ["Study 3", "Study 2", "Study 1", "Study 0"]);
    });

    test("still plays the sound when the count cannot be saved", async () => {
        // Arrange
        const { chrome, calls, storage } = loadBackground();
        storage.sync.set = async () => {
            throw new Error("too many writes");
        };

        // Act
        await chrome.runtime.onMessage.fire({ target: "background", type: "new-studies", data: [study] }, {}).catch(() => {});
        await settle();

        // Assert
        assert.equal(calls.sounds.length + calls.messages.filter((m) => m.type === "play-sound").length, 1);
    });

    test("keeps settings already synced from another computer on install", async (t) => {
        // Arrange
        startClock(t);
        const { chrome, storage } = loadBackground({ sync: { volume: 40, nameBlacklist: ["survey"] } });

        // Act
        const installed = chrome.runtime.onInstalled.fire({ reason: "install" });
        await advance(t, 2000);
        await installed;

        // Assert
        assert.equal(storage.sync.data.volume, 40);
        assert.deepEqual(storage.sync.data.nameBlacklist, ["survey"]);
        assert.equal(storage.sync.data.showNotification, true);
        assert.equal(storage.local.data.fastMode, false);
    });

    if (build === "chrome") {
        test("plays the next alert after the sound page failed to open once", async () => {
            // Arrange
            const { chrome, calls } = loadBackground();
            const openSoundPage = chrome.offscreen.createDocument;
            chrome.offscreen.createDocument = async () => {
                throw new Error("offscreen document could not be created");
            };
            const alert = { target: "background", type: "new-studies", data: [study] };
            await chrome.runtime.onMessage.fire(alert, {});
            chrome.offscreen.createDocument = openSoundPage;

            // Act
            await chrome.runtime.onMessage.fire(alert, {});

            // Assert
            assert.equal(calls.messages.filter((m) => m.type === "play-sound").length, 1);
        });
    }

        // Volume the alert was played at: Chrome sends it to its offscreen document, Firefox sets it on new Audio().
        const playedVolume = (calls) =>
            calls.messages.find((m) => m.type === "play-sound" && m.target === "offscreen-doc")?.data.volume ?? calls.sounds[0]?.volume;

        test("turns on sound, notifications and notify-once on a fresh install", async (t) => {
            // Arrange
            startClock(t);
            const { chrome, storage } = loadBackground();

            // Act
            const installed = chrome.runtime.onInstalled.fire({ reason: "install" });
            await advance(t, 2000);
            await installed;

            // Assert
            const { audioActive, showNotification, trackIds, audio, volume, activeTab } = storage.sync.data;
            assert.deepEqual({ audioActive, showNotification, trackIds, audio, volume, activeTab },
                { audioActive: true, showNotification: true, trackIds: true, audio: "alert1.mp3", volume: 100, activeTab: "settings" });
            assert.equal(storage.local.data.fastMode, false);
        });

        test("fills in missing settings on update without changing saved ones", async () => {
            // Arrange: an install that only ever saved two settings
            const { chrome, storage } = loadBackground({ sync: { audioActive: false, volume: 40 } });

            // Act
            await chrome.runtime.onInstalled.fire({ reason: "update" });

            // Assert
            const { audioActive, volume, showNotification, trackIds, audio, activeTab } = storage.sync.data;
            assert.deepEqual({ audioActive, volume, showNotification, trackIds, audio, activeTab },
                { audioActive: false, volume: 40, showNotification: true, trackIds: true, audio: "alert1.mp3", activeTab: "settings" });
            assert.equal(storage.local.data.fastMode, false);
            assert.equal(storage.local.data.fastModeInterval, 60);
        });

        test("plays the alert at full volume when no volume is saved", async () => {
            // Arrange
            const { chrome, calls } = loadBackground();

            // Act
            await chrome.runtime.onMessage.fire({ target: "background", type: "new-studies", data: [study] }, {});

            // Assert
            assert.equal(playedVolume(calls), 1);
            assert.equal(calls.errors.length, 0);
        });

        test("plays the alert silently when the volume is set to 0", async () => {
            // Arrange
            const { chrome, calls } = loadBackground({ sync: { volume: 0 } });

            // Act
            await chrome.runtime.onMessage.fire({ target: "background", type: "new-studies", data: [study] }, {});

            // Assert
            assert.equal(playedVolume(calls), 0);
        });

        describe("alert sound", () => {
            const CUSTOM_SOUND = { name: "ding.mp3", dataUrl: "data:audio/mpeg;base64,SUQzBAAAAAAA" };

            // What the alert was played from: Chrome sends it to its offscreen document,
            // Firefox gives it to new Audio().
            const playedSource = (calls) =>
                calls.messages.find((m) => m.type === "play-sound" && m.target === "offscreen-doc")?.data.src ?? calls.sounds[0]?.src;

            async function alertNewStudy(chrome) {
                await chrome.runtime.onMessage.fire({ target: "background", type: "new-studies", data: [study] }, {});
            }

            test("plays the bundled sound the user chose", async () => {
                // Arrange
                const { chrome, calls } = loadBackground({ sync: { audio: "robot.wav" } });

                // Act
                await alertNewStudy(chrome);

                // Assert
                assert.match(playedSource(calls), /\/audio\/robot\.wav$/);
            });

            test("plays the user's own sound when Custom is chosen", async () => {
                // Arrange
                const { chrome, calls } = loadBackground({ sync: { audio: "custom" }, local: { customSound: CUSTOM_SOUND } });

                // Act
                await alertNewStudy(chrome);

                // Assert
                assert.equal(playedSource(calls), CUSTOM_SOUND.dataUrl);
            });

            test("plays Alert 1 on a device that does not have the custom sound", async () => {
                // Arrange: the choice synced from another computer, the file did not
                const { chrome, calls } = loadBackground({ sync: { audio: "custom" } });

                // Act
                await alertNewStudy(chrome);

                // Assert
                assert.match(playedSource(calls), /\/audio\/alert1\.mp3$/);
            });

            test("plays Alert 1 when the saved custom sound is not audio", async () => {
                // Arrange
                const { chrome, calls } = loadBackground({
                    sync: { audio: "custom" },
                    local: { customSound: { name: "page.html", dataUrl: "data:text/html;base64,PHA+" } },
                });

                // Act
                await alertNewStudy(chrome);

                // Assert
                assert.match(playedSource(calls), /\/audio\/alert1\.mp3$/);
            });

            test("Test plays the custom sound too", async () => {
                // Arrange
                const { chrome, calls } = loadBackground({ sync: { audio: "custom" }, local: { customSound: CUSTOM_SOUND } });

                // Act
                await chrome.runtime.onMessage.fire({ target: "background", type: "play-sound" }, {});

                // Assert
                assert.equal(playedSource(calls), CUSTOM_SOUND.dataUrl);
            });
        });
  });
}
