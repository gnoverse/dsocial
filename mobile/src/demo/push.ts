// Push notifications in demo mode: only the user's choice, in memory. The OS permission is never read or asked.

export type DemoPushChoice = "on" | "off" | undefined;

export const demoPushState = (choice: DemoPushChoice): "on" | "off" => (choice === "on" ? "on" : "off");
