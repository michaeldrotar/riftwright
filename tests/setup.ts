/** Tests never reach other sites. Whatever the game asks of one stays unanswered. */
globalThis.fetch = () => new Promise(() => { });
