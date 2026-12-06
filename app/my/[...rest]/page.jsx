// app/my/[...rest]/page.jsx: any address under /my that is not a page of the workspace. It asks who the visitor is first (a visitor who is not signed in
// is sent to sign in, like on every private page) and then shows the workspace's own not-found page instead of the site-wide one.
import { notFound } from "next/navigation";
import { requireMy } from "../../../lib/my/server.js";

export default async function MyUnknownPage() {
  await requireMy();
  notFound();
}
