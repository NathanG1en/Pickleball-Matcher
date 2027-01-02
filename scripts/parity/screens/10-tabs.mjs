/**
 * Each screen: `name`, then `path` (or `web` and `mobile` when the routes differ).
 * Optional: `as` (username, or null for signed out), `scrolled` (also capture the scroll header),
 * `steps(page, app)` to reach a state first (`app` is "web" or "mobile"), `height` of the viewport.
 */
export default [
  { name: "welcome", path: "/", mobile: "/welcome", as: null },
  { name: "sign-in", web: "/player-login", mobile: "/login", as: null },
  { name: "sign-up", web: "/player-signup", mobile: "/signup", as: null },
  { name: "home", path: "/", scrolled: true },
  { name: "groups", web: "/players/groups", mobile: "/groups", scrolled: true },
  { name: "players", web: "/players/find", mobile: "/players", scrolled: true },
  { name: "training", path: "/training", scrolled: true },
  { name: "profile", web: "/players", mobile: "/profile", scrolled: true },
  { name: "player-profile", path: "/players/hermione", scrolled: true },
];
