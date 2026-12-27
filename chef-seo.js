/* Searchable public routes; the existing profile, enquiry and edit UI is retained. */
(function () {
  'use strict';
  const origin = 'https://cheflinksydney.com';
  const homeTitle = 'Find Chefs in Sydney | Chef Portfolios | ChefLink Sydney';
  const homeDescription = 'Discover Sydney chef portfolios, experience and signature dishes. Restaurants can explore profiles and contact chefs directly. Chefs can showcase their work.';
  const pages = {
    home: ['/', homeTitle, homeDescription],
    directory: ['/find-chefs/', 'Find Sydney Chefs for Restaurants & Cafés | ChefLink Sydney', 'Browse Sydney chef profiles by cuisine, location, experience and work preferences. Explore portfolios, save a shortlist and enquire directly with a chef.'],
    terms: ['/#terms', 'Terms & Conditions | ChefLink Sydney', 'Terms and conditions for using ChefLink Sydney.'],
    inquiry: ['/#enquiry', 'Contact a Chef | ChefLink Sydney', 'Send an enquiry directly to a chef on ChefLink Sydney.'],
    upload: ['/#create-profile', 'Create a Chef Profile | ChefLink Sydney', 'Showcase your cooking, experience and signature dishes with a ChefLink Sydney profile.'],
    admin: ['/#admin-cheflink', 'ChefLink Administration', 'ChefLink Sydney administration.']
  };
  function profilePath(id) {
    id = String(id);
    return /^\d{1,15}$/.test(id) && (window.CHEFLINK_SEO_IDS || []).includes(id)
      ? '/chefs/' + id + '/' : '/#chef=' + encodeURIComponent(id);
  }
  function meta(key, value, property = false) {
    const attr = property ? 'property' : 'name';
    let el = document.head.querySelector('meta[' + attr + '="' + key + '"]');
    if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.append(el); }
    el.content = value;
  }
  function describe(title, description, path, chef) {
    document.title = title;
    meta('description', description);
    let canonical = document.head.querySelector('link[rel="canonical"]');
    if (!canonical) { canonical = document.createElement('link'); canonical.rel = 'canonical'; document.head.append(canonical); }
    canonical.href = origin + path.split('#')[0];
    meta('og:title', title, true); meta('og:description', description, true);
    meta('og:url', canonical.href, true);
    meta('twitter:title', title); meta('twitter:description', description);
    const image = chef && /^https:\/\//i.test(chef.hero_url || chef.photo_url || '')
      ? (chef.hero_url || chef.photo_url) : (window.CHEFLINK_SEO_HOME_IMAGE || origin + '/webescapade-restaurant-example.jpg');
    meta('og:image', image, true); meta('twitter:image', image);
    let schema = document.getElementById('cl-seo-schema');
    if (chef && schema) {
      schema.textContent = JSON.stringify({
        '@context': 'https://schema.org', '@type': 'ProfilePage', url: canonical.href,
        name: title, mainEntity: { '@type': 'Person', name: chef.name,
          jobTitle: chef.title || 'Chef', description: chef.summary || '', url: canonical.href }
      });
    } else if (schema && schema.dataset.home) {
      schema.textContent = schema.dataset.home;
    }
  }
  function page(name) {
    const entry = pages[name];
    if (entry) describe(entry[1], entry[2], entry[0]);
    return entry ? entry[0] : null;
  }
  function profile(chef) {
    const path = profilePath(chef.id);
    const location = chef.location ? chef.location + ', Sydney' : 'Sydney';
    const title = chef.name + ' — ' + (chef.title || 'Chef') + ' in Sydney | ChefLink';
    const description = (chef.summary || 'Explore ' + chef.name + '’s chef portfolio, cooking and experience in ' + location + '. Contact the chef directly through ChefLink Sydney.').slice(0, 170);
    describe(title, description, path, chef);
    return path;
  }
  function pathRoute() {
    if (location.hash) return null; // Existing shared links and admin links take precedence.
    const path = location.pathname.replace(/\/index\.html$/, '/');
    if (/^\/find-chefs\/?$/.test(path)) return { page: 'directory' };
    const match = path.match(/^\/chefs\/(\d{1,15})\/?$/);
    return match ? { page: 'portfolio', id: match[1] } : null;
  }
  window.ChefSEO = { page, profile, profilePath, pathRoute };
  document.addEventListener('DOMContentLoaded', () => {
    const schema = document.getElementById('cl-seo-schema');
    if (schema) schema.dataset.home = JSON.stringify({ '@context': 'https://schema.org',
      '@type': 'WebSite', name: 'ChefLink Sydney', url: origin + '/', description: homeDescription });
  });
})();
