# Harbor 013 — verified three-player acceptance
Private isolated pilot only. Existing application remains untouched. The test uses three deliberately separate provider identities: sender, recipient and outsider. For a synthetic rehearsal they may be aliases controlled by one operator, not three human participants. Obtain consent before involving real email recipients. Neon admin pre-enrolls the test accounts (no password); public email sign-up stays disabled and verification required throughout. Only those accounts receive the requested sign-in OTP. Do not store codes, passwords, raw invitation links or JWTs in committed artifacts.
 
Prerequisites: Python 3, native Home 011 source and Node, configured Harbor Auth and Data API URLs (not a database-owner connection string). Set HARBOR_AUTH_URL and HARBOR_DATA_URL to the isolated project's actual endpoints, HARBOR_VERIFIED_TEST=isolated-pilot-only, and HARBOR_SENDER_EMAIL, HARBOR_RECIPIENT_EMAIL, HARBOR_OUTSIDER_EMAIL to the three approved addresses. Set HARBOR_FRUIT_INPUT to a clean original Home 011 fruit, HARBOR_FRUIT_EXPORT to the output path.
 
Run:
  node tests/hosted-home-bridge.mjs produce /path/to/Home011 first-fruit.json
  python hosted-positive.py
  node tests/hosted-home-bridge.mjs consume /path/to/Home011 verified-fruit.json
 
The harness prompts privately for each OTP. It refuses an unverified provider identity and verifies its database actor is the same subject. Creates separate test rooms, checks outsider isolation, refuses direct membership insertion, rejects wrong recipient/replay of the email-bound invitation, tests destination-owned gate, eight simultaneous HTTPS retries, tamper/nonce/decision/revocation controls, then exports the exact native fruit for independent import. Sign-out attempted in finally. Do not describe concurrent HTTP calls as independently observed PostgreSQL connections. No real human results or automatic imported achievements.
 
Current readiness: Python syntax check and the native Home 011 produce/consume pair passed on Jan 1, 2027. Hosted verified-positive test not yet run; test aliases and email verification must be authorized. No emails have been sent by this harness yet.

## Hosted witness update
Three actual provider-verified operator-controlled identities completed the positive test on January 1. Two earlier runs exposed identity mismatch and intermittent concurrent HTTP 400s, retained in VERIFIED-WITNESS.md. Last run eight requests converged immediately, exact returned fruit inherited offline, and all three sessions signed out. No real-user or launch claim.
