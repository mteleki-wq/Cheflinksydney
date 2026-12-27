# ChefLink public search pages

The existing application, editing access, profile approval, gallery styles,
shortlist and enquiry delivery remain in use. The publishing workflow adds
prerendered HTML at `/find-chefs/` and `/chefs/<numeric-id>/`. Profile URLs use
stable IDs so a chef can change their name without breaking shared links.
Existing `/#chef=<id>` and `/#find-chefs` links remain supported.

The workflow reads only approved rows and explicitly selected public fields
through the existing anonymous API. It does not read edit PINs, email addresses,
phone numbers, payment data, enquiries or admin sessions. It never writes to
Supabase. The public-only allowlist is also enforced after the fetch.

Publishing runs on main-branch updates, manually, and hourly. Google chooses
when to recrawl and index pages. A failed fetch or empty result fails the build
before deployment, preserving the last successful site. A profile withdrawal
is reflected in the next successful scheduled build; the browser also checks
the current public profile through the existing app on every direct visit.
For urgent removals, unapprove the profile and manually run the publishing
workflow; then use Search Console's removal tool if needed.

The generated sitemap includes the homepage, chef directory, signup page and
approved public profiles. No `lastmod` dates are fabricated. Pending profiles
and demo fallback profiles are never added to the sitemap or generated pages.

Local checks:

    python -m pip install -r requirements-seo.txt
    python seo-tests.py
    python seo-build.py --output /tmp/cheflink-site

The output directory must be outside this source repository. The full source
tree is copied before generating pages so the existing other project folders,
images, CSS and JavaScript remain published. Hidden development directories
and build/test scripts are excluded. GitHub Pages must use GitHub Actions as
its publishing source, preserving the existing custom domain.
