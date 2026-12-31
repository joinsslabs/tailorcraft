export function generateGrabJobBookmarklet(): string {
  const code = `(function(){
    var sel=(window.getSelection&&window.getSelection().toString().trim())||'';
    var el=document.querySelector('main,article,[role="main"],.jobs-description,.job-description,#jobDescriptionText')||document.body;
    var text=sel||(el?el.innerText:'');
    var title=(document.title||'').trim();
    var orig='';
    var links=document.querySelectorAll('a[href]');
    for(var i=0;i<links.length;i++){
      var h=links[i].href||'';
      var t=(links[i].innerText||'').toLowerCase();
      if(/greenhouse\\.io|lever\\.co|ashbyhq\\.com|smartrecruiters\\.com|myworkdayjobs\\.com/.test(h)||/apply on company|company site|apply externally/.test(t)){
        orig=h;break;
      }
    }
    var out=(orig?'Original Job Link: '+orig+'\\n':'')+(title?title+'\\n\\n':'')+text.slice(0,8000);
    if(navigator.clipboard&&navigator.clipboard.writeText){
      navigator.clipboard.writeText(out).then(function(){
        alert('TailorCraftedCV: Copied job description'+(orig?' + original apply link':'')+' to clipboard! Paste it into TailorCraftedCV.');
      });
    }else{
      prompt('Copy this job description:',out);
    }
  })();`;
  return `javascript:${encodeURIComponent(code.replace(/\n\s*/g, ''))}`;
}

/** The auto-fill script holds no personal details. It reads them from the clipboard when clicked. */
export const buildAutoFillBookmarklet = (script: string) =>
  `javascript:${encodeURIComponent(script.replace(/\n/g, ''))}`;
