# Harbor verified-player gate — actual hosted witness, 2027-01-01
 
The operator explicitly authorized three Gmail plus aliases representing sender, recipient, and outsider. All are controlled by one operator: three distinct managed-provider identities and three independently issued sessions, NOT three independent human participants. Managed auth sign-up stayed closed and email verification remained mandatory. No password, JWT, OTP, raw link, email address or live project secret is committed.
 
## Trial 1 — HOLD
Three provider email OTP sign-ins and distinct verified sessions passed. The database actor did not match the provider subject at the first identity check. The experiment stopped before creating rooms. Subsequent scoped SQL confirmed three email-verified provider records. Cause of the first mismatch is not established (possible synchronization delay). No bypass or auth schema mutation.
 
## Trial 2 — partial
Reauthenticated all three. JWT subjects matched their provider sessions; the DB actor matched. Each created its own independent room. Direct membership write, wrong recipient, invite replay, source's self-admission, outsider write and altered digest were refused. Eight overlapping HTTPS retries yielded five successes, three HTTP 400 responses, and exactly ONE persisted parcel. Error codes for those three responses were not logged in this trial; root cause remains open. No false concurrency pass claimed. No decision yet.
 
## Trial 3 — PASS
Same three identities reauthenticated. The original native Home 011 source generated a synthetic clean fruit with digest sha256:1776de5f95787b55b27c504d63e7c1dc7ef8fcbc7aae82e0fbc6db6755499200.
- Every verified subject matched the provider JWT and DB actor.
- Three separate new rooms created; each subject saw its own and not the other two.
- Direct membership insertion refused (403); correct recipient accepted email-bound invite; wrong recipient and reuse refused (400).
- Recipient opened the gate; source could not self-admit. Outsider send and modified digest refused.
- All eight overlapping HTTPS requests returned HTTP 200 with the same parcel ID. No retry branch needed in this run. A bounded retry for exact same nonce and payload was added to the harness for explicit SQLSTATE 23505, 40001 or 40P01, but was not exercised; no retry on authorization or validation failures. The earlier transient 400s remain unresolved, not attributed to those codes.
- Same nonce with changed body refused. Sender and recipient each read the exact same one parcel; outsider saw zero.
- Sender and outsider could not decide. Recipient KEPT. Decision reversal refused. Recipient revoked gate; new send refused. Malformed JWT refused (401).
- Returned portable object exactly matched original JSON and digest. A fresh Home 011 process with network namespace denied imported it as a candidate quest, with no imported achieved task.
- Sign-out completed; provider aggregate confirmed zero active sessions for the three test identities.
 
All three trials left distinct explicitly synthetic history. Eight total rooms include previous unverified-room rehearsal, two gates/one revoked, two parcels (one per route), one KEPT decision. Prior incomplete trial remains unaccepted; no real human outcome. Test identities remain enrolled and public sign-up remains closed. No publishing, billing upgrade, or changes to fellowSHIP production.
 
Hosted positive gate passes for this controlled test. Scale, repeat use, genuine independently controlled users, commit-consistent cross-route event replay, production onboarding, retention/erasure and investigation of the initial identity/concurrent response defects remain separate.
