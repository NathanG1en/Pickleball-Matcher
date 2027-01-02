/**
 * Opening the app with the sign-in saved on this phone (#354). Starting without a connection
 * keeps the person signed in, so their scores are still theirs; only the server ending the
 * sign-in signs them out. Storage is passed in so the tests can run it without a phone.
 */
export interface SavedSession<Account> {
  readonly token: string;
  /** Null when the server can't be reached and this phone never stored the account. */
  readonly account: Account | null;
}

export type RestoredSession<Account> =
  | { readonly status: "none" }
  | { readonly status: "ended" }
  | ({ readonly status: "open" } & SavedSession<Account>);

const START_TIMEOUT_MS = 6_000;

export async function restoreSession<Account>({
  readToken,
  readAccount,
  fetchAccount,
  timeoutMs = START_TIMEOUT_MS,
}: {
  readonly readToken: () => Promise<string | null>;
  readonly readAccount: () => Promise<string | null>;
  readonly fetchAccount: (token: string) => Promise<Account>;
  readonly timeoutMs?: number;
}): Promise<RestoredSession<Account>> {
  const token = await readToken();
  if (!token) return { status: "none" };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("Relly took too long to answer.")), timeoutMs);
    });
    return { status: "open", token, account: await Promise.race([fetchAccount(token), timeout]) };
  } catch (error) {
    if ((error as { status?: number }).status === 401) return { status: "ended" };
    return { status: "open", token, account: parseAccount<Account>(await readAccount().catch(() => null)) };
  } finally {
    clearTimeout(timer);
  }
}

function parseAccount<Account>(raw: string | null): Account | null {
  try {
    return raw ? (JSON.parse(raw) as Account) : null;
  } catch {
    return null;
  }
}
