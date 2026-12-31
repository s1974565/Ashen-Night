declare const TRIAL_PAGE: { stored: string; titles: Record<string, string> } | null;
declare const RECORD_PAGE: boolean;
declare module 'story-json' {
  const stories: Record<string, object>;
  export default stories;
}
declare module 'sound-worker' {
  const code: string;
  export default code;
}
declare module 'song-file' {
  const encoded: string;
  export default encoded;
}
