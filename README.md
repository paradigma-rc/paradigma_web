# Paradigma | مركز البحوث النظرية

A new lightweight bilingual static website starter for [paradigma-rc.com](https://paradigma-rc.com/), with a Supabase-ready data layer. HTML, CSS and native JavaScript; no web application server or UI framework. Node is only required at build time.

## Architecture

```text
GitHub repository -> GitHub Actions -> GitHub Pages (static files)
                                          |
                                    Browser (HTTPS)
                                          |
                             Supabase Auth + REST API
                                          |
                            PostgreSQL + RLS + RPC
```

Cloudflare can manage your DNS and TLS; Cloudflare Pages can also serve the same static build as an alternative. Do not point the production domain to this new build before review.

## Quick start

Requirements: Node.js 22+ and npm. Install from the lockfile:

```sh
npm ci
cp .env.example .env
npm run dev
```

Windows PowerShell: use `Copy-Item .env.example .env`. Preview at http://127.0.0.1:4173. Without credentials, the public pages still render, showing an explicit unconfigured state and disabling authentication. No invented content or credentials.

```sh
npm test
npm run build
```

The deployable files are generated in `dist/`. No Node process is required in production.

## Connect to Supabase

1. Use a **new or approved development Supabase project**. Review the existing production schema first; never run a fresh migration against the live database blindly.
2. Review and apply `supabase/migrations/001_initial.sql` using the Supabase CLI or SQL editor. It creates six public business tables with RLS, scoped grants, protected admin membership, indexes and a capacity-safe booking RPC. No sample records are inserted.
3. In project settings, find the project URL and publishable API key. Copy ONLY these public values into `.env`:

```dotenv
SITE_URL=https://paradigma-rc.com
SITE_BASE_PATH=
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_REPLACE_ME
```

Do not put a secret key, service role key, DB password, GitHub token, Cloudflare token or SMTP credentials in the frontend or repository. The builder rejects secret API keys, and writes only the explicitly selected public values into the bundle. A legacy anon JWT can be used instead of a publishable key.
4. Configure Supabase Auth email/password, email confirmation, Site URL, and allowlisted redirect URLs matching the deployed account page for both languages (for example `https://paradigma-rc.com/account/` and `https://paradigma-rc.com/en/account/`). Add development callbacks separately and remove them from production when appropriate. PKCE requires the original browser; app sessions are tab-scoped and the verifier is retained across tabs until consumed.
5. Configure a production SMTP service for confirmations and password recovery; use DNS verification (SPF/DKIM/DMARC) as appropriate. Configure Supabase Auth rate limits and CAPTCHA protection when available; a CAPTCHA-enabled Auth flow will need the corresponding frontend integration before enforcement.
6. Create administrator accounts via Supabase Auth first. In the **SQL editor only**, insert the actual authorized user UUID into `private.admin_users`. Do not grant roles via client-editable metadata.

```sql
insert into private.admin_users(user_id) values ('REPLACE_WITH_AUTHORIZED_USER_UUID');
```

7. Test with separate users: anonymous visitors, user A, user B and an administrator. Confirm that account records and unpublished content cannot be read or edited by unauthorized users. Test concurrent bookings on a capacity-1 event. Configure MFA, backups, rate limiting and operational monitoring before public use. The SQL migration has not been executed against your actual database.

### Data model

| Table | Purpose |
| --- | --- |
| research | Published articles, working papers and publication links |
| events | In-person and online events, times, publication status and capacity |
| news | News items |
| bookings | Private booking records; writes only via book_event RPC |
| membership_requests | Private applications; status changes only by admin |
| messages | Authenticated messages visible to sender and admin |

Admin roles are stored in a separate private schema; authorizations are enforced in Postgres, not by the UI. For public PDFs use explicitly approved HTTPS document URLs. Private files, storage upload policies and signed download URLs require a separate reviewed implementation before use.

## GitHub Pages deployment — main branch

The repository keeps one stable branch, `main`, with the original source and the generated static preview in `docs/`. No runtime server is required.

1. In **Settings > Pages > Build and deployment**, select **Deploy from a branch**, choose **main /docs**, and save. While migrating, keep the old `gh-pages` branch until the new deployment is verified.
2. Public design preview: https://paradigma-rc.github.io/paradigma_web/. It deliberately has no Supabase connection and includes noindex.
3. When source files change, run:

```sh
npm ci
npm test
npm run build:pages
git add docs
```

Commit the generated `docs/` together with the source changes on a feature branch, then merge the approved pull request. GitHub Pages publishes the `main/docs` snapshot. Do not edit generated files directly.

### Production custom domain (only after acceptance and backend tests)

Set the public build variables in your local environment, then set `PAGES_PUBLIC_RELEASE=true` and run `npm run build:pages`. Use `SITE_URL=https://paradigma-rc.com`, empty `SITE_BASE_PATH`, and the public Supabase URL/key; never commit .env or any secret. The released build removes the preview-only noindex on public pages. Root-domain releases use portable relative links so they also render at the GitHub project URL before cutover. The canonical URLs point to the approved custom domain. Keep the `docs/CNAME` file generated by GitHub when rebuilding for the custom domain. Verify the custom domain before changing Cloudflare DNS, then enforce HTTPS. Keep a backup of the old web DNS records and do not replace MX/TXT records. The initial domain build has no database connection until configured.

### Branch policy

- `main`: reviewed source and the live Pages build in docs/.
- `supabase-integration`: database, Auth and API integration work; merge only after staging tests.
- `feature/<topic>` and `fix/<topic>`: short-lived branches as needed; delete after merge.
- `gh-pages`: temporary migration source only; delete once Pages serves main/docs.
- The opt-in GitHub Actions workflow is retained as an alternative deployment mode; leave ENABLE_GITHUB_PAGES unset while publishing from main/docs.

Cloudflare Pages is another option: use build command `npm run build`, output directory `dist`, and public build variables. Its `_headers` support provides additional HTTP security headers; GitHub Pages cannot set arbitrary response headers, so a CSP meta tag is included.

## Project files

- `scripts/build.mjs`: generates 22 standalone pages with unique titles, canonical URLs, hreflang, CSP, sitemap and 404.
- `scripts/content.mjs`: Arabic/English translation and factual centre copy.
- `public/assets/css/site.css`: responsive design, RTL/LTR, accessible focus, reduced motion.
- `public/assets/js/app.js`: official Supabase JS client bundled locally (Auth, REST, RLS, booking RPC).
- `public/assets/media/`: original public WebP branding and images from the existing website, cached locally to avoid hotlinking.
- `supabase/migrations/`: reviewed starter database design.
- `.github/workflows/pages.yml`: opt-in GitHub Pages workflow.

## Scope and remaining production work

The redesign is a starter, not a verified replacement for the existing live system. Public information and images were sourced from the existing site; membership benefit copy and the short privacy/terms summary are draft wording for owner approval. No private production data was accessed.
The interface supports list/filter research, upcoming events, calendar list, online event filtering, news, login/signup/password reset, membership requests, authenticated messages, booking requests, and a basic administration form for creating content and reviewing applications. Actual data, Auth redirects and authorization must be tested in a configured Supabase environment. The new database is intentionally not wired to the existing production database.
Not yet included: full CMS edit/delete/upload UI, private file delivery, meeting URLs, booking cancellation, event reminders/push notifications, full calendar grid, advanced spam prevention, MFA enrollment UI, production-grade audit log and SEO article detail generation. List pages contain static metadata, but database-driven article text loads client-side; add pre-rendered item pages if article-level indexing matters.
Never merge/deploy to production before a staging acceptance test, security review, backup/rollback plan and approval of the copy, privacy notice, and policies.

## Sources

- Existing site: https://paradigma-rc.com/
- Original asset source: https://paradigma-rc.com/media/
- Supabase API keys: https://supabase.com/docs/guides/getting-started/api-keys
- Supabase RLS: https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase Auth: https://supabase.com/docs/guides/auth
- GitHub Pages: https://docs.github.com/en/pages
