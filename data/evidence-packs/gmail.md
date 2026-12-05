# Evidence pack: Gmail

Product: Gmail
Provider path: google
Log: docs/evidence/hands-on/google.md
Tested: 2026-12-05

Gmail-specific findings. Findings that apply to every Google product (testing limits, branding, consent screens) are in `data/providers/google.json`.

| ID  | Topic  | Fact                                                                                                                                                                                      | On-screen text |
| --- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| GC4 | scopes | In the same Google Cloud project, drive.file, email, profile and openid showed as non-sensitive, gmail.send as sensitive, and gmail.readonly as restricted (listed under "Gmail scopes"). | "Gmail scopes" |
