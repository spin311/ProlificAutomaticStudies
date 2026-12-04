// Taken studies (chrome|firefox/dist/takenStudies.js): asks the page bridge which studies
// the user has reserved, started or submitted on Prolific itself and keeps their ids in
// storage.local, where the popup reads them to dim those studies.
// Run: node --test tests/*.test.js
const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const { createChrome, createStorage, createPage, loadScripts, dist, startClock, advance } = require("./support/sandbox");

const ID_A = "6745aa000000000000000001";
const ID_B = "6745aa000000000000000002";
const ID_C = "6745aa000000000000000003";
const CHECK_INTERVAL_MS = 5 * 1000;
const TAKEN_STUDY_IDS_LIMIT = 1000;

// Stands in for pageBridge.js: answers each request synchronously with `answer.value`.
function answerAsBridge(window, answer) {
    window.addEventListener("psn:taken-studies-request", () => {
        window.dispatchEvent(new CustomEvent("psn:taken-studies-result", { detail: answer.value }));
    });
}

const BUILDS = ["chrome", "firefox"];

for (const build of BUILDS) {
  describe(build, () => {
    function openProlificTab({ storage = createStorage(), answer = { value: "[]" } } = {}) {
        const { chrome } = createChrome({ storage });
        const { globals } = createPage();
        answerAsBridge(globals.window, answer);
        loadScripts([dist(build, "takenStudies.js")], { chrome, globals });
        return { storage, answer };
    }

    function countLocalWrites(storage) {
        const writes = { count: 0 };
        storage.onChanged.addListener((changes, areaName) => {
            if (areaName === "local" && "takenStudyIds" in changes) writes.count += 1;
        });
        return writes;
    }

    test("keeps the studies taken on Prolific for the popup", async (t) => {
        // Arrange
        startClock(t);

        // Act
        const { storage } = openProlificTab({ answer: { value: JSON.stringify([ID_A, ID_B]) } });
        await advance(t, 0);

        // Assert
        assert.deepEqual(Array.from(storage.local.data.takenStudyIds), [ID_A, ID_B]);
    });

    test("notices a study taken later while the tab stays open", async (t) => {
        // Arrange
        startClock(t);
        const { storage, answer } = openProlificTab();
        await advance(t, 0);

        // Act
        answer.value = JSON.stringify([ID_C]);
        await advance(t, CHECK_INTERVAL_MS);

        // Assert
        assert.deepEqual(Array.from(storage.local.data.takenStudyIds), [ID_C]);
    });

    test("adds to the studies other tabs have kept", async (t) => {
        // Arrange
        startClock(t);
        const storage = createStorage({ local: { takenStudyIds: [ID_A] } });

        // Act
        openProlificTab({ storage, answer: { value: JSON.stringify([ID_B, ID_A]) } });
        await advance(t, 0);

        // Assert
        assert.deepEqual(Array.from(storage.local.data.takenStudyIds), [ID_A, ID_B]);
    });

    test("does not write when no study is new", async (t) => {
        // Arrange
        startClock(t);
        const storage = createStorage({ local: { takenStudyIds: [ID_A] } });
        const writes = countLocalWrites(storage);

        // Act
        openProlificTab({ storage, answer: { value: JSON.stringify([ID_A]) } });
        await advance(t, 3 * CHECK_INTERVAL_MS);

        // Assert
        assert.equal(writes.count, 0);
    });

    test("ignores answers that are not lists of study ids", async (t) => {
        // Arrange: any script on the page can answer the request
        startClock(t);
        const answer = { value: "not json" };
        const { storage } = openProlificTab({ answer });
        await advance(t, 0);

        // Act
        answer.value = JSON.stringify({ id: ID_A });
        await advance(t, CHECK_INTERVAL_MS);
        answer.value = JSON.stringify(["<img src=x>", 42, null, ID_B.toUpperCase(), ID_C]);
        await advance(t, CHECK_INTERVAL_MS);

        // Assert
        assert.deepEqual(Array.from(storage.local.data.takenStudyIds), [ID_C]);
    });

    test("drops the oldest studies past the limit", async (t) => {
        // Arrange
        startClock(t);
        const stored = Array.from({ length: TAKEN_STUDY_IDS_LIMIT }, (_, i) => i.toString(16).padStart(24, "0"));
        const storage = createStorage({ local: { takenStudyIds: stored } });

        // Act
        openProlificTab({ storage, answer: { value: JSON.stringify([ID_A]) } });
        await advance(t, 0);

        // Assert
        const kept = Array.from(storage.local.data.takenStudyIds);
        assert.equal(kept.length, TAKEN_STUDY_IDS_LIMIT);
        assert.equal(kept[0], stored[1]);
        assert.equal(kept.at(-1), ID_A);
    });
  });
}
