# The code emails

Sign-up and "Forgot password" email a six-digit code. The text of both is in
`supabase/templates`, and `supabase/config.toml` uses it locally. The hosted
project does not read those files, so set it up once by hand:

1. Authentication → Emails → **SMTP settings**: turn on a custom sender.
   Supabase's own only writes to the project's team. For Gmail: host
   `smtp.gmail.com`, port `465`, the full Gmail address as the username and
   the sender, and a Google **app password** as the password.
2. Authentication → Emails → **Templates**: paste `confirmation.html` into
   "Confirm sign up" and `recovery.html` into "Reset password". The subject
   of both is `{{ .Token }} is your Paisa code`.
3. Authentication → Sign In / Providers → **Email**: "Confirm email" on, code
   length `6` (`CODE_LENGTH` in `src/lib/schemas/auth.ts`), expiry `3600`.

A new template goes live before the app that expects it, or the other way
round: do both close together, because an app that asks for a code cannot use
an email that carries a link.
