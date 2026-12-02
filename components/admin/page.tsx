import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSession, sessionCookie } from "@/lib/media/auth";
import { authConfig, MediaError, mediaConfig, mediaEnabled } from "@/lib/media/config";
import { renderSafeRead } from "@/lib/media/server-boundary";
import { Studio, type StudioPage } from "./studio";
import { Login } from "./login";

export async function AdminPage({ page }: { page: StudioPage | "login" }) {
  let authenticated: boolean;
  let liveUrl: string;
  try {
    if (!mediaEnabled()) throw new MediaError(503, "disabled", "Media management is disabled.");
    liveUrl = authConfig().origin;
    mediaConfig();
    const jar = cookies();
    authenticated = await renderSafeRead(async () =>
      Boolean(await getSession((await jar).get(sessionCookie())?.value)),
    );
  } catch (error) {
    return (
      <main className="studio-login">
        <div className="studio-login-card">
          <h1>Studio unavailable</h1>
          <p role="alert">{error instanceof MediaError ? error.message : "The session service is temporarily unavailable."}</p>
          <a href="/">Return to Mofko Frames</a>
        </div>
      </main>
    );
  }
  if (page === "login") {
    if (authenticated) redirect("/admin");
    return <Login />;
  }
  if (!authenticated) redirect("/admin/login");
  return <Studio page={page} liveUrl={liveUrl} />;
}
