# 004. Send email over SMTP

- **Status**: accepted
- **Context**: Sign-up and password reset need email. Each provider has its own API, and people already have one they use.
- **Decision**: Send with Nodemailer over SMTP, which every major provider supports. Without `SMTP_URL`, development saves emails to `.data/emails` and shows them on `/dev/emails`. Production refuses to start without it.
- **Consequences**:
  - Changing provider means changing one setting.
  - Emails go out once, after the response. A failed one is logged, not retried, and the person can ask for another.
