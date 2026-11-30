# Feedback and complaints page

`/complaints/` is for ordinary feedback about JDPI services, access and communication. It is separate from `/safeguarding/`, which uses JDPI's Microsoft 365 mailbox route for confidential case details. The complaints page points safety and abuse concerns to the safeguarding page and asks visitors not to include names of affected people, sensitive personal details or documents in the FormSubmit form.

The complaints form posts to FormSubmit for `complaints@jdpimaiduguri.org` using the recipient in `config/complaints.json`. Name, reply email, phone and programme/location are optional. If a visitor selects "Yes, using the details I provided," the form requires an email address or phone number before submission. The form uses FormSubmit's default CAPTCHA, a honeypot and a dedicated `/complaints/thanks/` redirect. No attachments or autoresponse are configured. The thanks page does not claim inbox delivery.

`/complaints/privacy/` describes FormSubmit processing and its stated 30-day submission archive. JDPI email retention is not asserted. FormSubmit's activation link must be confirmed in the complaints inbox before real submissions should be invited.

## Activation and delivery check

1. Submit a clearly labelled fictional test from the complaints form to request activation.
2. An inbox owner opens the expected FormSubmit activation email at `complaints@jdpimaiduguri.org` and activates the address.
3. Submit a second fictional test, complete FormSubmit's security check, then confirm the email arrives in the complaints inbox.
4. Only then treat the route as ready for public complaints. Use the direct email link as a fallback.

Provider documentation: https://formsubmit.co/documentation and https://formsubmit.co/privacy.pdf.
