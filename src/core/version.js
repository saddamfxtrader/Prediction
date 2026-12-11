/**
 * Versions written into every record and Export file (README "রেকর্ড ও Export").
 *   APP_VERSION          raised in every pull request that changes the app (the service
 *                        worker's cache name follows it: btc-candle-v40)
 *   APP_COMMIT           the git commit, when known (no build step: the page cannot know it)
 *   FILE_SCHEMA_VERSION  raised when the records or the Export file change shape
 * The signal rule's own version is SIGNAL.ruleVersion (src/config.js).
 */
export const APP_VERSION = '40';
export const APP_COMMIT = null;
export const FILE_SCHEMA_VERSION = 4;
