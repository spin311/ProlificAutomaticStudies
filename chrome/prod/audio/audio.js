chrome.runtime.onMessage.addListener(handleMessages);

async function handleMessages(message) {
    // Return early if this message isn't meant for the offscreen document.
    if (message.target !== 'offscreen-doc') {
        return;
    }

    // Dispatch the message to an appropriate handler.
    switch (message.type) {
        case 'play-sound':
            await playSound(message.data);
            break;
    }
}

async function playSound(data) {
    try {
        // Error if we received the wrong kind of data.
        if (typeof data !== 'object' || typeof data.src !== 'string' || !('volume' in data)) {
            throw new TypeError(
                `Value provided must be an 'object' with 'src' and 'volume' properties, got '${typeof data}'.`
            );
        }
        // A bundled file (/audio/...) or the user's own sound as a data: URL.
        let audio = new Audio(data.src);
        audio.volume = data.volume;
        // Awaited, so a sound that fails to play is logged below.
        await audio.play();
    } catch (error) {
        console.error(error);
    }
}
