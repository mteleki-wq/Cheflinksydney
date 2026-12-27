"""Prerender only approved, explicitly allowlisted public chef information.

Runs at deploy time and hourly. A failed API read fails the build, preserving
the previous deployment. Never uses a service key, edit PIN or admin endpoint.
"""
import argparse
import base64
import copy
import hashlib
import html
import json
import re
import shutil
import urllib.parse
import urllib.request
from pathlib import Path
from bs4 import BeautifulSoup

ORIGIN = 'https://cheflinksydney.com'
ROOT = Path(__file__).resolve().parent
FIELDS = ('id,created_at,name,title,location,rate,experience,availability,cuisine,'
          'work_type,summary,bio,qualifications,restaurants,photo_url,hero_url,'
          'gallery_urls,dishes,approved,featured,graduate,presentation:theme->presentation')
HOME_TITLE = 'Find Chefs in Sydney | Chef Portfolios | ChefLink Sydney'
HOME_DESCRIPTION = 'Discover Sydney chef portfolios, experience and signature dishes. Restaurants can explore profiles and contact chefs directly. Chefs can showcase their work.'

def text(value):
    return str(value or '').strip()

def esc(value):
    return html.escape(text(value), quote=True)

def array(value):
    if isinstance(value, list): return value
    try:
        out = json.loads(value or '[]')
        return out if isinstance(out, list) else []
    except (TypeError, ValueError): return []

def image(value):
    value = text(value)
    if re.match(r'^https://[^\s<>]+$', value, re.I): return value
    if re.match(r'^data:image/(?:png|jpeg|webp|avif);base64,[A-Za-z0-9+/=]+$', value): return value
    return ''

def path(chef):
    return '/chefs/' + str(chef['id']) + '/'

def fetch_public(source):
    url = re.search(r"const SUPABASE_URL\s*=\s*['\"]([^'\"]+)", source).group(1)
    key = re.search(r"const SUPABASE_KEY\s*=\s*['\"]([^'\"]+)", source).group(1)
    rows = []
    for offset in range(0, 100000, 500):
        query = urllib.parse.urlencode({'select': FIELDS, 'approved': 'eq.true',
                                       'order': 'id.desc', 'offset': offset, 'limit': 500})
        request = urllib.request.Request(url + '/rest/v1/Chefs?' + query,
                     headers={'apikey': key, 'Authorization': 'Bearer ' + key})
        with urllib.request.urlopen(request, timeout=45) as response:
            batch = json.load(response)
        if not isinstance(batch, list): raise ValueError('Public chef read did not return a list')
        rows.extend(batch)
        if len(batch) < 500: break
    else: raise ValueError('Chef pagination limit exceeded')
    return rows

def public_rows(rows):
    allowed = {p.split(':')[0] for p in FIELDS.split(',')}
    result = []
    for row in rows:
        if row.get('approved') is not True: continue
        if not re.fullmatch(r'\d{1,15}', str(row.get('id', ''))): continue
        if not text(row.get('name')): continue
        result.append({k: v for k, v in row.items() if k in allowed})
    if len({str(r['id']) for r in result}) != len(result): raise ValueError('Duplicate chef IDs')
    return result

def append_html(node, value):
    node.clear()
    if '<' not in value:
        node.string=html.unescape(value)
        return
    for child in list(BeautifulSoup(value, 'html.parser').contents): node.append(child)

def card(c):
    href = path(c); cid = str(c['id'])
    go = f'href="{href}" onclick="ChefDiscovery.openCard(event,\'{cid}\')"'
    cover = image(c.get('hero_url')); portrait = image(c.get('photo_url'))
    cuisines = ''.join(f'<span class="tag">{esc(x)}</span>' for x in array(c.get('cuisine'))[:3])
    years = c.get('experience')
    experience = f'{esc(years)} years’ experience' if years else ('New graduate' if c.get('graduate') else '')
    return f'''<article class="chef-card cl-card">
    <div class="card-hero"><a class="cl-cover-link" {go} aria-label="View {esc(c['name'])}’s portfolio">
    {f'<img src="{esc(cover)}" loading="lazy" decoding="async" alt="Cooking by {esc(c["name"])}">' if cover else ''}
    <div class="card-hero-overlay"></div></a></div>
    <div class="card-body"><div class="card-top">
    {f'<img class="card-photo" src="{esc(portrait)}" loading="lazy" alt="{esc(c["name"])}">' if portrait else ''}
    <div><a class="card-name cl-name-link" {go}>{esc(c['name'])}</a><div class="card-title">{esc(c.get('title'))}</div></div></div>
    <div class="cl-card-cuisines">{cuisines}</div>
    <div class="card-meta"><span>{esc(c.get('location'))}</span><span>{experience}</span></div>
    <p class="card-summary">{esc(c.get('summary') or 'Explore this chef’s experience and cooking.')}</p>
    <a class="cl-view" {go}>View portfolio ↗</a></div></article>'''

def metadata(doc, title, description, route, schema, picture=''):
    doc.title.string = title
    tags = [('name', 'description', description), ('name', 'robots', 'index, follow, max-image-preview:large'),
            ('property','og:type','website'), ('property','og:site_name','ChefLink Sydney'),
            ('property','og:locale','en_AU'), ('property','og:title',title),
            ('property','og:description',description), ('property','og:url',ORIGIN + route),
            ('name','twitter:card','summary_large_image'), ('name','twitter:title',title),
            ('name','twitter:description',description)]
    picture = picture if picture.startswith('https://') else ORIGIN + '/webescapade-restaurant-example.jpg'
    tags += [('property','og:image',picture),('name','twitter:image',picture)]
    for attr,key,value in tags:
        tag=doc.head.find('meta',attrs={attr:key})
        if not tag: tag=doc.new_tag('meta');tag[attr]=key;doc.head.append(tag)
        tag['content']=value
    canonical=doc.head.find('link',rel='canonical')
    if not canonical:canonical=doc.new_tag('link',rel='canonical');doc.head.append(canonical)
    canonical['href']=ORIGIN+route
    old=doc.find(id='cl-seo-schema')
    if old:old.decompose()
    ld=doc.new_tag('script',type='application/ld+json',id='cl-seo-schema')
    ld.string=json.dumps(schema,ensure_ascii=False).replace('<','\\u003c')
    doc.head.append(ld)

def active(doc, name):
    for page in ('home','directory','portfolio','upload','inquiry','terms','admin'):
        node=doc.find(id='page-'+page)
        if node: node['style']='display:block' if page==name else 'display:none'
    for page in ('home','directory','upload'):
        for prefix in ('nl-','ml-'):
            node=doc.find(id=prefix+page)
            if node:
                classes=[v for v in node.get('class',[]) if v!='active']
                if page==name:classes.append('active')
                node['class']=classes

def fill_profile(doc,c):
    for key,value in [('pf-name',c['name']),('pf-title-el',c.get('title')),('pf-bio',c.get('bio') or c.get('summary')),('pf-quals',c.get('qualifications'))]:
        doc.find(id=key).string=text(value)
    for key,value,alt in [('pf-hero',c.get('hero_url'), 'Cooking by '+c['name']),('pf-photo',c.get('photo_url'),c['name'])]:
        node=doc.find(id=key);node['src']=image(value);node['alt']=alt
    cuisines=array(c.get('cuisine'))
    append_html(doc.find(id='pf-cuisines'), ''.join(f'<span class="tag">{esc(v)}</span>' for v in cuisines))
    append_html(doc.find(id='pf-cuisine-list'), ''.join(f'<div class="sidebar-row">{esc(v)}</div>' for v in cuisines))
    append_html(doc.find(id='pf-meta'), ' · '.join(esc(v) for v in [c.get('location'),f'{c["experience"]} years’ experience' if c.get('experience') else '',c.get('rate')] if v))
    append_html(doc.find(id='pf-restaurants'), ''.join(f'<span class="tag">{esc(v)}</span>' for v in array(c.get('restaurants'))))
    for key in ('pf-bio','pf-quals'):
        if not doc.find(id=key).get_text(strip=True) and key=='pf-bio':doc.find(id=key).parent['hidden']=''
    values=[('Status',c.get('availability') or 'Discuss with chef'),('Work Type',', '.join(map(str,array(c.get('work_type')))) or 'Discuss with chef'),('Rate',c.get('rate') or 'Discuss with chef'),('Location',c.get('location') or 'Discuss with chef')]
    append_html(doc.find(id='pf-sidebar'), ''.join(f'<div class="sidebar-row"><span>{esc(k)}</span><span>{esc(v)}</span></div>' for k,v in values))
    shots=[];seen=set();dishes=array(c.get('dishes'))
    config=c.get('presentation') if isinstance(c.get('presentation'),dict) else {}
    captions=config.get('captions',[]) if isinstance(config.get('captions'),list) else []
    for i,src in enumerate(array(c.get('gallery_urls'))):
        if not image(src) or src in seen:continue
        dish=next((d for d in dishes if isinstance(d,dict) and d.get('img')==src),{})
        cap=next((d for d in captions if isinstance(d,dict) and (d.get('index')==i or d.get('src')==src)),{})
        shots.append(dict(dish,img=src,name=cap.get('caption',dish.get('name',''))));seen.add(src)
    for dish in dishes:
        if not isinstance(dish,dict):continue
        src=dish.get('img')
        if src in seen:continue
        if image(src) or dish.get('name') or dish.get('desc'):shots.append(dish)
        if src:seen.add(src)
    gallery=doc.find(id='pf-gallery');gallery['class']='cp-gallery cp-'+(config.get('layout') if config.get('layout') in ['classic','magazine','cinematic','story'] else 'classic')
    gallery['data-motion']='false'
    append_html(gallery,''.join(f'''<figure class="cp-shot">{f'<img src="{esc(image(d.get("img")))}" alt="{esc(d.get("name") or c["name"]+" portfolio photo")}" loading="lazy">' if image(d.get('img')) else ''}<figcaption class="cp-caption"><h3>{esc(d.get('name') or 'From the kitchen')}</h3><p>{esc(d.get('desc'))}</p></figcaption></figure>''' for d in shots))
    doc.find(id='pf-dishes-section')['style']='display:none'
    doc.find(id='pf-gallery-section')['style']='display:block' if shots else 'display:none'
    doc.select_one('#pf-gallery-section .pf-section-title').string='From My Kitchen'

def build(output, rows=None):
    source=(ROOT/'index.html').read_text()
    chefs=public_rows(fetch_public(source) if rows is None else rows)
    if not chefs:raise ValueError('No approved profiles returned; leaving existing deployment in place')
    output=Path(output).resolve()
    if output==ROOT or ROOT in output.parents:raise ValueError('Build output must be outside the source repository')
    output.mkdir(parents=True,exist_ok=True)
    # Include every existing website and asset, including the other projects.
    for entry in ROOT.iterdir():
        if entry.name.startswith('.') or entry.name in {'scripts','tests','seo-build.py','seo-tests.py','requirements-seo.txt','SEO.md'}:continue
        target=output/entry.name
        if entry.is_dir():shutil.copytree(entry,target,dirs_exist_ok=True)
        else:shutil.copy2(entry,target)
    for old in ('chefs','find-chefs'):
        target=output/old
        if target.exists():shutil.rmtree(target)
    media=output/'seo-media';media.mkdir(exist_ok=True)
    embedded=re.compile(r'data:image/(jpeg|png|webp|avif|svg\+xml);base64,([A-Za-z0-9+/=]+)')
    def externalize(value):
        def replace(match):
            raw=base64.b64decode(match[2],validate=True)
            extension={'jpeg':'jpg','svg+xml':'svg'}.get(match[1],match[1])
            name=hashlib.sha256(raw).hexdigest()[:24]+'.'+extension
            (media/name).write_bytes(raw)
            return ORIGIN+'/seo-media/'+name
        return embedded.sub(replace,value)
    # Move, rather than re-encode, the image bytes. Each identical image is
    # cached once across the homepage, directory and all chef portfolios.
    source=externalize(source)
    default_image=re.search(r"window\.__clDishDefault=['\"]([^'\"]+)",source)
    home_image=default_image.group(1) if default_image else ORIGIN+'/webescapade-restaurant-example.jpg'
    for chef in chefs:
        for field in ('photo_url','hero_url','gallery_urls','dishes','presentation'):
            value=chef.get(field)
            if isinstance(value,str):chef[field]=externalize(value)
            elif isinstance(value,(dict,list)):chef[field]=json.loads(externalize(json.dumps(value)))
    soup=BeautifulSoup(source,'html.parser')
    if not soup.head.find('base'):soup.head.insert(0,soup.new_tag('base',href='/'))
    cards=''.join(card(c) for c in chefs)
    append_html(soup.find(id='featured-grid'),''.join(card(c) for c in chefs if c.get('featured')))
    append_html(soup.find(id='dir-grid'),cards)
    home_schema={'@context':'https://schema.org','@graph':[
        {'@type':'Organization','@id':ORIGIN+'/#organization','name':'ChefLink Sydney','url':ORIGIN+'/'},
        {'@type':'WebSite','name':'ChefLink Sydney','url':ORIGIN+'/','description':HOME_DESCRIPTION}]}
    home=copy.deepcopy(soup);active(home,'home');metadata(home,HOME_TITLE,HOME_DESCRIPTION,'/',home_schema,home_image)
    (output/'index.html').write_text(str(home))
    directory=copy.deepcopy(soup);active(directory,'directory')
    directory.select_one('#page-directory h1').string='Find Chefs in Sydney'
    directory.find(id='dir-count').string=f'{len(chefs)} chef profiles · confirm availability directly'
    schema={'@context':'https://schema.org','@type':'CollectionPage','name':'Find Chefs in Sydney','url':ORIGIN+'/find-chefs/',
      'mainEntity':{'@type':'ItemList','itemListElement':[{'@type':'ListItem','position':i+1,'name':c['name'],'url':ORIGIN+path(c)} for i,c in enumerate(chefs)]}}
    metadata(directory,'Find Sydney Chefs for Restaurants & Cafés | ChefLink Sydney',
      'Browse Sydney chef profiles by cuisine, location, experience and work preferences. Explore portfolios, save a shortlist and enquire directly with a chef.','/find-chefs/',schema,home_image)
    (output/'find-chefs').mkdir();(output/'find-chefs/index.html').write_text(str(directory))
    urls=['/','/find-chefs/','/chef-signup.html','/founding-chefs.html']
    for c in chefs:
        doc=copy.deepcopy(soup);active(doc,'portfolio');fill_profile(doc,c)
        title=c['name']+' — '+(c.get('title') or 'Chef')+' in Sydney | ChefLink'
        desc=text(c.get('summary') or f'Explore {c["name"]}’s chef portfolio, cooking and experience in Sydney. Contact the chef directly through ChefLink Sydney.')[:170]
        schema={'@context':'https://schema.org','@type':'ProfilePage','name':title,'url':ORIGIN+path(c),
          'mainEntity':{'@type':'Person','name':c['name'],'jobTitle':c.get('title') or 'Chef','description':text(c.get('summary')),'url':ORIGIN+path(c)}}
        metadata(doc,title,desc,path(c),schema,image(c.get('hero_url') or c.get('photo_url')))
        dest=output/path(c).lstrip('/');dest.mkdir(parents=True);(dest/'index.html').write_text(str(doc));urls.append(path(c))
    (output/'chef-seo-routes.js').write_text('window.CHEFLINK_SEO_IDS='+json.dumps([str(c['id']) for c in chefs])+';\nwindow.CHEFLINK_SEO_HOME_IMAGE='+json.dumps(home_image)+';\n')
    sitemap='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+''.join('<url><loc>'+ORIGIN+html.escape(u)+'</loc></url>\n' for u in urls)+'</urlset>\n'
    (output/'sitemap.xml').write_text(sitemap)
    (output/'robots.txt').write_text('User-agent: *\nAllow: /\n\nSitemap: '+ORIGIN+'/sitemap.xml\n')
    (output/'.nojekyll').touch()
    print(f'Built {len(chefs)} approved public chef pages and {len(urls)} sitemap URLs')
    return chefs

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--output',required=True)
    parser.add_argument('--fixture',help='Local test data; never used by production workflow')
    args=parser.parse_args()
    build(args.output,json.loads(Path(args.fixture).read_text()) if args.fixture else None)
