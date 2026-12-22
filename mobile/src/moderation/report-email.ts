// The email a guest sends to report a post or an account. Pure: no React Native import.
import { reasonLabel, type ReasonKey } from "./reasons.ts";
import { REPORT_EMAIL } from "../constants/contact.ts";

export type ReportTarget =
  | { kind: "post"; userPostsAddr: string; threadId: number; postId: number; authorName: string }
  | { kind: "account"; address: string; name: string };

type ReportNetwork = { label: string; chainId: string; realm: string; gnoweb: string };

/** The content's path in the realm: a thread is `addr/threadId`, a reply `addr/threadId/postId`, an account its address. */
const contentPath = (target: ReportTarget): string => {
  if (target.kind === "account") return target.address;
  const thread = `${target.userPostsAddr}/${target.threadId}`;
  return target.postId === target.threadId ? thread : `${thread}/${target.postId}`;
};

export const reportEmailUrl = ({
  target,
  reason,
  comment,
  network,
}: {
  target: ReportTarget;
  reason: ReasonKey;
  comment: string;
  network: ReportNetwork;
}): string => {
  const label = target.kind === "post" ? "Post" : "Account";
  const path = contentPath(target);
  const realmPath = network.realm.replace(/^gno\.land\//, "");
  const link = network.gnoweb ? `${network.gnoweb}/${realmPath}:${path}` : `${network.realm}:${path}`;
  const lines = [`${label}: ${link}`, `Network: ${network.label} (${network.chainId})`, `Reason: ${reasonLabel(reason)}`];
  const body = comment.trim() === "" ? lines.join("\n") : `${lines.join("\n")}\n\n${comment}`;
  const subject = `dSocial report: ${reasonLabel(reason)}`;
  return `mailto:${REPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
};
