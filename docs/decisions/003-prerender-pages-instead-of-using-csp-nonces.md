# 003. Prerender pages instead of using CSP nonces

- **Status**: accepted
- **Context**: A Content Security Policy with nonces blocks injected inline scripts, but a nonce must be new for every request. Next.js can't put one in a page it prepared at build time, so its scripts would be blocked in production.
- **Decision**: Prerender pages, and allow inline scripts in the policy with `'unsafe-inline'`. The rest of the policy stays strict: scripts, forms, and connections only to this site, no plugins, and no framing.
- **Consequences**:
  - Pages show at once, and new static pages work without extra steps.
  - The policy doesn't stop an injected inline script. React escapes text, so treat `dangerouslySetInnerHTML` as a security review.
  - An app with stricter needs can switch by following Next.js's [CSP guide](https://nextjs.org/docs/app/guides/content-security-policy). Every page is then rendered for each request.
