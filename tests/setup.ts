/** Tests never reach other sites. The game's own site answers, and whatever it asks of another stays unanswered. */
globalThis.fetch = async (url) => url === '/' ? new Response() : new Promise(() => { });
