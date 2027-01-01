# Home 014 reproducible source delta

Apply this patch to the exact Home 011 source ZIP (SHA-256 017c21d9af047bce14ca7a3368cfeb0bf5fd3358feb4063947d4213d2d08a2c4). Use patch -p1 from the extracted root. The pilot-specific HTTPS hostnames are intentionally replaced with placeholders; privately substitute the authorized Neon Auth and Data API base URLs in HarborOrgan.java and desktop/harbor_home.py. No signer or provider credentials included. Rebuild and run the tests described in README-014.md. This is a source-only working draft, no publication or deployment.
