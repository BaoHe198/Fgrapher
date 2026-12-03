/** The shape our list routes answer with (CLAUDE.md, API conventions). */
export interface ApiAnswer<T> {
  data?: T;
  total?: number;
  page?: number;
  totalPages?: number;
}

/**
 * GET one of our own routes from the browser. Null when no usable answer
 * came back: the connection dropped, the server failed, or it refused.
 *
 * Written for the lists that load after the page (sweep of 03/12/2026):
 * each did `fetch().then(res => res.json())` with nothing for a failure, so
 * a dropped connection left its placeholder on screen for good, and a
 * server error read as "nothing here" — an empty trash, no notifications.
 * A caller shows <LoadFailed> on null.
 */
export async function apiGet<T>(url: string): Promise<ApiAnswer<T> | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return (await res.json()) as ApiAnswer<T>;
  } catch {
    return null;
  }
}
