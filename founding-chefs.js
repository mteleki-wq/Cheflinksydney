/* Application drafts stay on this page. Only the visitor's email app sends them. */
(function(){
  'use strict';
  const form=document.getElementById('fc-form');if(!form)return;
  const value=id=>document.getElementById(id).value.trim();
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const body=['Hi Marc,','',"I’d like to apply for a ChefLink Sydney founding chef place.",'',
      'Name: '+(value('fc-name')||'[Your name]'),'Chef background: '+value('fc-stage'),
      'Sydney area: '+(value('fc-location')||'[Your area]'),'Setup preference: '+value('fc-help'),
      '', 'Existing ChefLink portfolio link (if any): ', '',
      'Please let me know whether a place is available and confirm the 12-month free access dates.',
      'I understand this application does not guarantee a place, enquiries or work.','', 'Thank you.'].join('\n');
    document.getElementById('fc-draft').value=body;
    document.getElementById('fc-mail').href='mailto:marc@webescapade.com?subject='+encodeURIComponent('ChefLink founding chef application')+'&body='+encodeURIComponent(body);
    document.getElementById('fc-email-preview').hidden=false;
    const status=document.getElementById('fc-status');status.textContent='Your draft is ready. Nothing has been sent. Open your email app to review and send it.';status.focus();
  });
  document.getElementById('fc-copy').addEventListener('click',async()=>{
    const draft=document.getElementById('fc-draft'),status=document.getElementById('fc-status');
    try{if(!navigator.clipboard?.writeText)throw Error('unavailable');await navigator.clipboard.writeText(draft.value);status.textContent='Email text copied. Paste it into an email to marc@webescapade.com and send when ready.';}
    catch{draft.focus();draft.select();status.textContent='Select and copy the draft, then email it to marc@webescapade.com. Nothing has been sent.';}
  });
})();
