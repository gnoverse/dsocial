import { jsonStore } from "@gno/utils/json-store";

// Whether the first-launch demo offer was shown: the one thing demo mode writes to the phone.
const store = jsonStore<{ offered: boolean }>("dsocial-demo.json");

export const wasOffered = (): boolean => store.read().offered === true;

export const markOffered = () => store.write({ offered: true });
