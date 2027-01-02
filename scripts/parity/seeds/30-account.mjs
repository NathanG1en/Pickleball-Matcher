import { createHash } from "node:crypto";

/**
 * Players for the account recovery screens. Codes normally come from Neon Auth, which is off
 * here, so each app gets a made-up code stored the way the app stores its own links. A code works
 * once: run `up.mjs --reseed` before capturing `verify-email-done` or `reset-password-done` again.
 */
const hash = (token) => createHash("sha256").update(token).digest("hex");

export default async function seed({ api, sql, data }) {
  const player = async (username, name) => {
    const email = `${username}@example.com`;
    const { account, token } = await api("POST", "/auth/signup", {
      username, name, gender: "male", password: data.password, customRating: true, initialRating: 3.5, email,
    });
    data.tokens[username] = token;
    return { id: account.id, email };
  };

  // Stays unverified for the profile card.
  await player("fredweasley", "Fred Weasley");

  data.recovery = {
    web: { code: "111111", ...(await player("georgeweasley", "George Weasley")) },
    mobile: { code: "222222", ...(await player("percyweasley", "Percy Weasley")) },
  };
  for (const { id, email, code } of [data.recovery.web, data.recovery.mobile]) {
    await sql`insert into email_verification_tokens (id, account_id, email, token_hash, expires_at)
      values (${`evt_${code}`}, ${id}, ${email}, ${hash(code)}, now() + interval '30 days')`;
    await sql`insert into password_reset_tokens (id, account_id, token_hash, expires_at)
      values (${`rst_${code}`}, ${id}, ${hash(code)}, now() + interval '30 days')`;
  }
}
