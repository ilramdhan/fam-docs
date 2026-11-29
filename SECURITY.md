# Security Policy

FamDocs is a zero-knowledge (end-to-end encrypted) document vault. Please report vulnerabilities **privately** via GitHub: *Security > Report a vulnerability* (private vulnerability reporting). Do not open public issues for security problems.

We aim to acknowledge reports within 3 days. Supported version: latest `main`.

If you deploy FamDocs for others you are the data controller (UU PDP No. 27/2022): notify affected users and the authority within 3x24 hours of a confirmed incident.

## Known limitations (security review 2026-11-30)

- A malicious **server** can plant a family vault-key grant for a member (grants are not signed), so documents created afterwards could be readable by the server. The fingerprint check only protects the granter. Planned fix: per-user signing keys.
- Anyone with a fresh session can replace the passphrase-wrapped private key (vault recover without proof of possession). The recovery key still restores access.
- Google sign-in skips TOTP; Google accounts are never linked implicitly to an existing email account.
- Family names are stored in plaintext (shown in invitation emails).
- Sign-up responses are generic, but a successful sign-up can still be told apart from a refused one (response fields, timing). Mainly relevant with `ALLOW_PUBLIC_SIGNUP=true`.

---

# Kebijakan Keamanan (ID)

Laporkan kerentanan **secara privat** lewat GitHub: *Security > Report a vulnerability*. Jangan membuka issue publik. Kami berupaya merespons dalam 3 hari. Versi yang didukung: `main` terbaru. Jika Anda men-deploy FamDocs untuk orang lain, Anda adalah pengendali data (UU PDP No. 27/2022): beri tahu pengguna terdampak dan otoritas dalam 3×24 jam setelah insiden terkonfirmasi.

Batasan yang diketahui (review 2026-11-30): server jahat bisa menanam grant vault key (grant belum ditandatangani); sesi fresh bisa mengganti kunci privat terbungkus passphrase (recovery key tetap memulihkan); sign-in Google melewati TOTP (tanpa penautan otomatis ke akun email); nama keluarga plaintext; respons sign-up generik tetapi sign-up sukses masih bisa dibedakan (field/timing).
