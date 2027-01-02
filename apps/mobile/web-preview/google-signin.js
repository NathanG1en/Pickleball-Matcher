// Browser stand-in for Google sign-in. Used only by the parity screenshots (scripts/parity), which
// also answer the token exchange: this made-up token can't sign anyone in.
exports.GoogleSignin = {
  configure() {},
  hasPlayServices: async () => true,
  signIn: async () => ({ type: "success", data: { idToken: "parity-id-token" } }),
  signOut: async () => null,
};
