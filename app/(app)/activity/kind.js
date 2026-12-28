// app/(app)/activity/kind.js — one icon and one colour per kind of activity row, for the log (page.jsx) and for the
// dashboard's Activity tab. `type` is the filter a row belongs under.
import { FileText, Send, Eye, UserPlus, Trophy, Settings2, Link2, Landmark } from "lucide-react";

export const KIND = {
  quote: { Icon: FileText, c: "blue", type: "quote" },
  proposal: { Icon: Link2, c: "blue", type: "proposal" },
  sent: { Icon: Send, c: "blue", type: "proposal" },
  open: { Icon: Eye, c: "amber", type: "proposal" },
  // a bank on its deal room link (lib/dealNotify.js)
  bank: { Icon: Landmark, c: "green", type: "bank" },
  lead: { Icon: UserPlus, c: "amber", type: "lead" },
  won: { Icon: Trophy, c: "green", type: "won" },
  sys: { Icon: Settings2, c: "muted", type: "sys" },
};
export const kindOf = (row) => KIND[row?.kind] || KIND.quote;
