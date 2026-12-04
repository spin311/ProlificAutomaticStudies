// Studies the user has reserved, started or submitted on Prolific itself, not from
// the popup. pageBridge.ts reads them from Prolific's own stores; this file asks it
// every few seconds on every Prolific page and adds new ones to storage.local, where
// the popup reads them to dim those studies. Nothing is fetched from Prolific.

const TAKEN_STUDIES_REQUEST_EVENT = "psn:taken-studies-request";
const TAKEN_STUDIES_RESULT_EVENT = "psn:taken-studies-result";
const TAKEN_STUDY_IDS_KEY = "takenStudyIds";
// Weeks of studies, like the popup's opened ones; the oldest drop off first.
const TAKEN_STUDY_IDS_LIMIT = 1000;
// Prolific ids are MongoDB ObjectIds.
const TAKEN_STUDY_ID_PATTERN = /^[0-9a-f]{24}$/;
// More than one page of Prolific's submissions, and far fewer than anyone takes at once.
const TAKEN_STUDIES_MAX_PER_ANSWER = 200;
// A study stays reserved or in progress for minutes, so a few seconds never miss one.
const TAKEN_STUDIES_CHECK_MS = 5 * 1000;
const TAKEN_STUDIES_LOCK = "psn-taken-studies";

// Ids this page has already stored, so an unchanged answer costs no storage access.
const storedTakenIds = new Set<string>();

// Any script on the page can answer the request, so only well-formed ids are kept.
function requestTakenStudyIds(): string[] {
    let answer: unknown = null;
    const onResult = (event: Event): void => {
        answer = (event as CustomEvent).detail;
    };
    window.addEventListener(TAKEN_STUDIES_RESULT_EVENT, onResult);
    try {
        // The bridge answers inside this call, so the answer is in place when it returns.
        window.dispatchEvent(new CustomEvent(TAKEN_STUDIES_REQUEST_EVENT));
    } finally {
        window.removeEventListener(TAKEN_STUDIES_RESULT_EVENT, onResult);
    }
    return parseTakenStudyIds(answer);
}

function parseTakenStudyIds(answer: unknown): string[] {
    if (typeof answer !== "string") return [];
    let data: unknown;
    try {
        data = JSON.parse(answer);
    } catch {
        return [];
    }
    if (!Array.isArray(data)) return [];
    const ids = data.slice(0, TAKEN_STUDIES_MAX_PER_ANSWER)
        .filter((id): id is string => typeof id === "string" && TAKEN_STUDY_ID_PATTERN.test(id));
    return [...new Set(ids)];
}

// Read and write under one lock, so two Prolific tabs can't drop each other's ids.
async function storeTakenStudyIds(ids: string[]): Promise<void> {
    const store = async (): Promise<void> => {
        const result = await browser.storage.local.get(TAKEN_STUDY_IDS_KEY);
        const stored: string[] = Array.isArray(result[TAKEN_STUDY_IDS_KEY]) ? result[TAKEN_STUDY_IDS_KEY] : [];
        const storedIds = new Set(stored);
        const newIds = ids.filter((id) => !storedIds.has(id));
        if (newIds.length === 0) return;
        await browser.storage.local.set({ [TAKEN_STUDY_IDS_KEY]: [...stored, ...newIds].slice(-TAKEN_STUDY_IDS_LIMIT) });
    };
    await ("locks" in navigator ? navigator.locks.request(TAKEN_STUDIES_LOCK, store) : store());
}

async function recordTakenStudies(): Promise<void> {
    const ids = requestTakenStudyIds().filter((id) => !storedTakenIds.has(id));
    if (ids.length === 0) return;
    try {
        await storeTakenStudyIds(ids);
        ids.forEach((id) => storedTakenIds.add(id));
    } catch (error) {
        // Tried again at the next check: the ids are not marked as stored.
        console.error("Prolific Studies Notifier: could not keep the taken studies", error);
    }
}

void recordTakenStudies();
setInterval(() => void recordTakenStudies(), TAKEN_STUDIES_CHECK_MS);
