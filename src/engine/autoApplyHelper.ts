import type { ResumeData } from '../types';

export function extractApplyEmail(description: string, url?: string): string | null {
  if (url && url.toLowerCase().startsWith('mailto:')) {
    return url.slice(7).split('?')[0].trim();
  }
  const matches = description.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g);
  if (!matches || matches.length === 0) return null;

  // Prefer recruiting/jobs/careers emails
  const preferred = matches.find((m) =>
    /^(jobs|careers|talent|recruiting|hr|apply|hiring)@/i.test(m)
  );
  return preferred || matches[0];
}

export function buildMailtoHref(
  email: string,
  roleTitle: string,
  company: string,
  resume: ResumeData,
  coverLetter: string
): string {
  const subject = `Application for ${roleTitle}${company ? ` at ${company}` : ''} — ${resume.name}`;
  const body = `${coverLetter}\n\n---\nResume attached.\nPortfolio / Links: ${resume.links.join(', ')}`;
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(body)}`;
}

export interface AutoFillProfile {
  name: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  github: string;
  workAuth: string;
  noticePeriod: string;
  salary: string;
  coverLetter: string;
}

export function generateAutoFillBookmarklet(profile: AutoFillProfile): string {
  const payload = JSON.stringify(profile);
  const code = `(function(){
    var d=${payload};
    var parts=(d.name||'').trim().split(/\\s+/);
    var first=parts[0]||'', last=parts.slice(1).join(' ')||'';
    var setVal=function(el,val){
      if(!val||el.value)return false;
      var proto=el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
      var desc=Object.getOwnPropertyDescriptor(proto,'value');
      if(desc&&desc.set){desc.set.call(el,val);}else{el.value=val;}
      el.dispatchEvent(new Event('input',{bubbles:true}));
      el.dispatchEvent(new Event('change',{bubbles:true}));
      return true;
    };
    var filled=0;
    document.querySelectorAll('input,textarea').forEach(function(el){
      if(el.type==='hidden'||el.type==='submit'||el.type==='button'||el.type==='file'||el.disabled)return;
      var hint=((el.name||'')+' '+(el.id||'')+' '+(el.placeholder||'')+' '+(el.getAttribute('aria-label')||'')+' '+(el.labels&&el.labels[0]?el.labels[0].innerText:'')).toLowerCase();
      if(/first.?name|fname|given.?name/.test(hint)){if(setVal(el,first))filled++;}
      else if(/last.?name|lname|family.?name|surname/.test(hint)){if(setVal(el,last))filled++;}
      else if(/full.?name|\\bname\\b/.test(hint)&&!/company|user/.test(hint)){if(setVal(el,d.name))filled++;}
      else if(/e-?mail/.test(hint)){if(setVal(el,d.email))filled++;}
      else if(/phone|mobile|tel/.test(hint)){if(setVal(el,d.phone))filled++;}
      else if(/city|location|address/.test(hint)){if(setVal(el,d.location))filled++;}
      else if(/linkedin/.test(hint)){if(setVal(el,d.linkedin))filled++;}
      else if(/github|portfolio|website|url/.test(hint)){if(setVal(el,d.github||d.linkedin))filled++;}
      else if(/salary|compensation|pay/.test(hint)){if(setVal(el,d.salary))filled++;}
      else if(/notice|start.?date|availab/.test(hint)){if(setVal(el,d.noticePeriod))filled++;}
      else if(/sponsor|authoriz|visa|eligib/.test(hint)){if(setVal(el,d.workAuth))filled++;}
      else if(el.tagName==='TEXTAREA'&&(/cover|letter|why|note|summary|additional/.test(hint))){if(setVal(el,d.coverLetter))filled++;}
    });
    alert('TailorCraft Auto-Fill: populated '+filled+' field(s)! Review and attach your .docx/.pdf resume before submitting.');
  })();`;
  return `javascript:${encodeURIComponent(code.replace(/\n\s*/g, ''))}`;
}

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
        alert('TailorCraft: Copied job description'+(orig?' + original apply link':'')+' to clipboard! Paste it into TailorCraft.');
      });
    }else{
      prompt('Copy this job description:',out);
    }
  })();`;
  return `javascript:${encodeURIComponent(code.replace(/\n\s*/g, ''))}`;
}
