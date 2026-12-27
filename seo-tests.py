import importlib.util
import json
import tempfile
import unittest
from pathlib import Path
from bs4 import BeautifulSoup

SPEC=importlib.util.spec_from_file_location('seo_builder',Path(__file__).resolve().parent/'seo-build.py')
seo=importlib.util.module_from_spec(SPEC);SPEC.loader.exec_module(seo)

class PublicSearchPages(unittest.TestCase):
    def fixture(self):
        return {'id':123,'approved':True,'name':'Test Chef <script>alert(1)</script>',
          'title':'Pastry Chef','location':'Sydney CBD','summary':'Sydney pastry and seasonal menus.',
          'bio':'A public culinary background.','cuisine':'["French", "Pastry"]',
          'gallery_urls':'["https://example.org/dish.jpg"]','dishes':'[]',
          'featured':True,'email':'PRIVATE_EMAIL_SENTINEL','phone':'PRIVATE_PHONE_SENTINEL',
          'edit_pin':'PRIVATE_PIN_SENTINEL','paid_at':'PRIVATE_PAYMENT_SENTINEL'}

    def test_only_approved_allowlisted_information_is_published(self):
        with tempfile.TemporaryDirectory() as out:
            row=self.fixture();pending=dict(row,id=124,approved=False,name='PENDING_CHEF_SENTINEL')
            seo.build(out,[row,pending])
            target=Path(out)/'chefs/123/index.html'
            body=target.read_text();doc=BeautifulSoup(body,'html.parser')
            self.assertEqual(doc.select_one('#pf-name').get_text(),row['name'])
            self.assertIn('A public culinary background.',doc.select_one('#page-portfolio').get_text())
            self.assertEqual(doc.select_one('link[rel=canonical]')['href'],seo.ORIGIN+'/chefs/123/')
            self.assertEqual(doc.select_one('#page-portfolio')['style'],'display:block')
            self.assertEqual(doc.select_one('#page-home')['style'],'display:none')
            self.assertEqual(doc.select_one('base')['href'],'/')
            for secret in ['PRIVATE_EMAIL_SENTINEL','PRIVATE_PHONE_SENTINEL','PRIVATE_PIN_SENTINEL','PRIVATE_PAYMENT_SENTINEL','PENDING_CHEF_SENTINEL']:
                self.assertNotIn(secret,body)
            self.assertFalse((Path(out)/'chefs/124').exists())
            self.assertNotIn('/chefs/124/',(Path(out)/'sitemap.xml').read_text())
            schema=json.loads(doc.select_one('#cl-seo-schema').string)
            self.assertEqual(schema['mainEntity']['name'],row['name'])
            self.assertNotIn('<script>alert(1)</script>',body)
            directory=BeautifulSoup((Path(out)/'find-chefs/index.html').read_text(),'html.parser')
            self.assertIsNotNone(directory.select_one('#dir-grid a[href="/chefs/123/"]'))

    def test_withdrawn_profiles_leave_no_generated_page_or_sitemap_entry(self):
        with tempfile.TemporaryDirectory() as out:
            first=self.fixture();second=dict(first,id=125,name='Another Chef')
            seo.build(out,[first,second])
            seo.build(out,[dict(first,approved=False),second])
            self.assertFalse((Path(out)/'chefs/123').exists())
            self.assertNotIn('/chefs/123/',(Path(out)/'sitemap.xml').read_text())

    def test_unexpected_empty_read_does_not_replace_the_existing_site(self):
        with tempfile.TemporaryDirectory() as out:
            sentinel=Path(out)/'index.html';sentinel.write_text('LAST_SUCCESSFUL_SITE')
            with self.assertRaises(ValueError):seo.build(out,[])
            self.assertEqual(sentinel.read_text(),'LAST_SUCCESSFUL_SITE')

    def test_media_cannot_insert_script_urls(self):
        self.assertEqual(seo.image('javascript:alert(1)'),'')
        self.assertEqual(seo.image('data:text/html,<script>alert(1)</script>'),'')
        self.assertEqual(seo.image('https://example.org/dish.jpg'),'https://example.org/dish.jpg')

if __name__=='__main__':unittest.main()
