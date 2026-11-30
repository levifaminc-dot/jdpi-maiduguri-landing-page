# Safeguarding reporting form

The public `/safeguarding/` page accepts a concern without requiring a name or contact details. Its dedicated Vercel function sends a plain-text message only to `safeguarding@jdpimaiduguri.org`. The existing general-contact FormSubmit account is not used. The website does not save reports in a database or accept attachments. Staff who can access the safeguarding mailbox control the resulting email copies.

## Release gate

The form returns a service-unavailable response until `SAFEGUARDING_MAIL_ENABLED=true` is set on the Vercel project. **Do not expose the page as a working form or enable it before the checks below pass.** The direct email link remains an alternative, but should not be presented as a substitute for a functioning web form.

1. Confirm that `safeguarding@jdpimaiduguri.org` is an Exchange Online mailbox and review who has access to it. Enable appropriate account security and agree on how the safeguarding team monitors and retains reports.
2. Register a separate single-tenant Microsoft Entra application named **JDPI Safeguarding Website Mailer**. It needs no redirect URI or interactive sign-in. Do **not** add tenant-wide Microsoft Graph `Mail.Send` application consent: Exchange Online Application RBAC grants the scoped mail role independently, and a tenant-wide grant would defeat that scope.
3. In Exchange Online PowerShell, create a service-principal pointer for that app, a management scope matching only the safeguarding mailbox, and an `Application Mail.Send` role assignment using that scope. The administrator needs the [roles Microsoft lists for this operation](https://learn.microsoft.com/en-us/exchange/permissions-exo/application-rbac#requirements). Review the exact mailbox filter against the live recipient before assigning the role. Test that the safeguarding mailbox is in scope and another mailbox is out of scope. Microsoft notes that effective permissions also include any separate Entra grants, so check there are no unscoped mail grants.
4. Create a client secret for the separate app. Store it only in Vercel's encrypted Production environment variable `SAFEGUARDING_CLIENT_SECRET`; never put it in Git, Sanity, the browser, or chat. Set `SAFEGUARDING_TENANT_ID`, `SAFEGUARDING_CLIENT_ID`, and `SAFEGUARDING_SENDER` as Production environment variables. Rotate the secret before expiry.
5. Add a Vercel Firewall rule for `/api/safeguarding` to rate-limit repeated POSTs. Vercel [supports rate limiting on Hobby](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting), with one rule per project; check whether the project already uses that slot. The code also limits input length, restricts same-origin browser requests and rejects unexpected content types, but these do not replace a firewall rule.
6. Enable `SAFEGUARDING_MAIL_ENABLED=true`, deploy, submit a fictional test report, and have an authorised safeguarding mailbox user confirm receipt. Also test a failed submission and the direct email alternative. Do not use real case information in tests.

Microsoft Graph's [sendMail API](https://learn.microsoft.com/en-us/graph/api/user-sendmail?view=graph-rest-1.0) returns HTTP 202 when accepted, which is not proof of mailbox delivery. The live receipt check is required before telling visitors the form works.

## Setup status (30 November 2026)

- The separate app is registered with client ID `e791c5a6-57d4-439f-94da-30d0163ac06f`. Its Microsoft Graph API permissions list is empty; no tenant-wide `Mail.Send` grant was made.
- Exchange organisation customisation is enabled. The Exchange service principal and the `JDPI Safeguarding Mailbox Only` management scope exist. The filter matched one UserMailbox, `safeguarding@jdpimaiduguri.org`. The mailbox showed no explicit non-inherited delegates or forwarding address at the time of inspection; JDPI should still review mailbox account security and retention with its safeguarding lead.
- The `Application Mail.Send` role assignment is **not yet created**. Exchange rejected the assignment from Tayo's session for lack of an effective unrestricted delegating role, although the account appears as a Global Administrator and Exchange Administrator in Entra. A temporary direct Organization Management membership was added with JDPI's approval, but a refreshed session still received the same error. That temporary membership was removed and its absence verified. Do not leave broad administrator membership in place while troubleshooting; use an established Exchange organisation administrator or investigate role propagation with Microsoft.
- The Vercel Firewall rule `Safeguarding form rate limit` is published for POST `/api/safeguarding`: 10 requests per IP in 600 seconds, then HTTP 429.
- No client secret, Vercel production variables or live delivery test have been completed. Keep `SAFEGUARDING_MAIL_ENABLED` unset/false and do not publish this page as a working form until they are verified.

## Privacy and operations

- Vercel and Microsoft 365 process the submitted content to deliver it; the form does not claim end-to-end encryption.
- The function intentionally does not log report content, names, contact details, access tokens, or Microsoft error bodies. Generic errors tell visitors to use the mailbox directly.
- A reporter can leave identifying details blank. The form accepts only text and offers a visible warning about shared-device browser history.
- If the service is down, keep the direct mailbox channel visible and investigate through service status and non-sensitive metrics; never request real report content for troubleshooting.
- Review mailbox delegates, retention, incident response, and any legal/privacy wording with JDPI's safeguarding lead before public launch.
